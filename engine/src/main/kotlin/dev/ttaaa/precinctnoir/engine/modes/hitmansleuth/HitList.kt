package dev.ttaaa.precinctnoir.engine.modes.hitmansleuth

import dev.ttaaa.precinctnoir.engine.core.api.ConfigOption
import dev.ttaaa.precinctnoir.engine.core.api.ConfigSpec
import dev.ttaaa.precinctnoir.engine.core.api.FlowMode
import dev.ttaaa.precinctnoir.engine.core.api.ModeSerializers
import dev.ttaaa.precinctnoir.engine.core.api.Tx
import dev.ttaaa.precinctnoir.engine.core.board.Board
import dev.ttaaa.precinctnoir.engine.core.board.ShiftMove
import dev.ttaaa.precinctnoir.engine.core.board.Tile
import dev.ttaaa.precinctnoir.engine.core.cards.Deck
import dev.ttaaa.precinctnoir.engine.core.cards.PlayerSecret
import dev.ttaaa.precinctnoir.engine.core.cards.replace
import dev.ttaaa.precinctnoir.engine.core.flow.GameState
import dev.ttaaa.precinctnoir.engine.core.flow.Outcome
import dev.ttaaa.precinctnoir.engine.core.flow.Pending
import dev.ttaaa.precinctnoir.engine.core.flow.PendingKind
import dev.ttaaa.precinctnoir.engine.core.ids.Roster
import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.ids.SuspectId
import dev.ttaaa.precinctnoir.engine.core.legal.Choice
import dev.ttaaa.precinctnoir.engine.core.legal.CollapseChoice
import dev.ttaaa.precinctnoir.engine.core.legal.CollapseOpt
import dev.ttaaa.precinctnoir.engine.core.legal.CommonActions
import dev.ttaaa.precinctnoir.engine.core.legal.Opt
import dev.ttaaa.precinctnoir.engine.core.legal.PickChoice
import dev.ttaaa.precinctnoir.engine.core.legal.PickOpt
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftChoice
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftOpt
import dev.ttaaa.precinctnoir.engine.core.legal.SimpleOpt
import dev.ttaaa.precinctnoir.engine.core.legal.TargetChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetOpt
import dev.ttaaa.precinctnoir.engine.core.persist.EngineJson
import dev.ttaaa.precinctnoir.engine.core.persist.Migration
import dev.ttaaa.precinctnoir.engine.core.rng.Rng
import dev.ttaaa.precinctnoir.engine.core.rules.EvidencePlacement
import dev.ttaaa.precinctnoir.engine.core.rules.Hunch
import dev.ttaaa.precinctnoir.engine.core.rules.Queries
import dev.ttaaa.precinctnoir.engine.core.view.BoardView
import dev.ttaaa.precinctnoir.engine.core.view.PendingView
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.CardsDrawn
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Collapsed
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Escaped
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Exonerated
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Exposed
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.GameOver
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.GameStarted
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.IdentityChosen
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Killed
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.ListCardReturned
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Nudged
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Shifted
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.TargetRevealed
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.TurnStarted
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.YouDrew
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.YourIdentity
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListStep.BeginTurn
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListStep.EndTurn
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListStep.Start
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

private typealias HitTx = Tx<HitListModel, HitListStep, HitListEvent>

/** The Hit List (internal id `hitman_sleuth`): a Hitman works down a secret list, a Sleuth hunts them. See docs/RULES.md §4. */
object HitList : FlowMode<HitListModel, HitListStep, HitListEvent, HitListView>() {
    const val SIZE = 5
    const val LIST_SIZE = 4
    const val SLEUTH_OPENING_DRAW = 3

    /** Escape draws a disguise and, if it works, one more card for the list. */
    const val ESCAPE_NEEDS = 2

    /** Pending-decision prompts (public i18n keys). */
    object Prompts {
        const val CHOOSE_IDENTITY = "choose_identity"
        const val NEW_IDENTITY = "new_identity"
        const val TURN = "turn"
        const val EXONERATE_PLACE = "exonerate_place"
        const val RETURN_CARD = "return_card"
        const val COLLAPSE_MORE = "collapse_more"
    }

    object Actions {
        const val SHIFT = CommonActions.SHIFT
        const val COLLAPSE = CommonActions.COLLAPSE
        const val STOP_COLLAPSING = CommonActions.STOP_COLLAPSING
        const val KILL = "kill"
        const val ESCAPE = "escape"
        const val EXPOSE = "expose"
        const val EXONERATE = "exonerate"
        const val EXONERATE_PLACE = "exonerate_place"
        const val CHOOSE_IDENTITY = "choose_identity"
        const val RETURN_CARD = "return_card"
    }

    object Reasons {
        const val LIST_COMPLETE = "list_complete"
        const val SLEUTH_ELIMINATED = "sleuth_eliminated"
        const val HITMAN_EXPOSED = "hitman_exposed"
    }

    override val id: String = "hitman_sleuth"
    override val schemaVersion: Int = 2
    override val players: IntRange = 2..2
    override val configSpec: ConfigSpec = ConfigSpec(
        listOf(
            ConfigOption.Toggle("interrogateDeadOnBoard", default = true),
            ConfigOption.Toggle("hitListVisibleToHitman", default = false),
        ),
    )
    override val serializers = ModeSerializers(
        HitListModel.serializer(),
        HitListStep.serializer(),
        HitListEvent.serializer(),
        HitListView.serializer(),
    )

    /** v2 added `leads`; a game saved before has learned nothing yet, which its default says. */
    override val migrations: List<Migration> = listOf(Migration(1) { it })

    override fun begin(players: Int, config: JsonObject, rng: Rng): HitListModel {
        val settings = EngineJson.decodeFromJsonElement(HitListConfig.serializer(), config)
        settings.hitmanSeat?.let { require(it in 0..1) { "hitmanSeat must be 0 or 1, got $it" } }
        val suspects = rng.shuffled((0..<Roster.SIZE).map(::SuspectId)).take(SIZE * SIZE)
        val (list, afterList) = Deck(rng.shuffled(suspects)).drawN(LIST_SIZE)
        val (identity, deck) = afterList.draw()
        val hitman = Seat(settings.hitmanSeat ?: rng.nextInt(2))
        return HitListModel(
            config = settings,
            hitman = hitman,
            board = Board.of(SIZE, SIZE, suspects),
            deck = deck,
            secrets = List(2) { if (it == hitman.index) PlayerSecret(identity) else PlayerSecret() },
            hitList = list,
        )
    }

    override fun firstSteps(model: HitListModel): List<HitListStep> = listOf(Start)

    override fun run(tx: HitTx, step: HitListStep) {
        when (step) {
            Start -> start(tx)
            is BeginTurn -> {
                tx.public(TurnStarted(step.seat, tx.model.turn))
                tx.await(step.seat, PendingKind.TURN, Prompts.TURN)
            }
            is EndTurn -> {
                tx.model = tx.model.copy(turn = tx.model.turn + 1)
                tx.push(BeginTurn(if (step.seat == tx.model.hitman) tx.model.sleuth else tx.model.hitman))
            }
        }
    }

    override fun resolve(tx: HitTx, pending: Pending, choice: Choice) {
        val seat = pending.actor
        when (choice.action) {
            Actions.SHIFT -> shift(tx, seat, (choice as ShiftChoice).let { ShiftMove(it.line, it.by) })
            Actions.COLLAPSE -> collapse(tx, seat, choice as CollapseChoice)
            Actions.STOP_COLLAPSING -> tx.push(EndTurn(seat))
            Actions.KILL -> kill(tx, seat, (choice as TargetChoice).target)
            Actions.ESCAPE -> escape(tx, seat)
            Actions.EXPOSE -> expose(tx, seat, (choice as TargetChoice).target)
            Actions.EXONERATE -> drawForExonerate(tx, seat)
            Actions.EXONERATE_PLACE -> exonerate(tx, seat, (choice as PickChoice).cards.single())
            Actions.CHOOSE_IDENTITY -> chooseIdentity(tx, seat, (choice as PickChoice).cards.single(), pending.prompt)
            Actions.RETURN_CARD -> returnCard(tx, (choice as PickChoice).cards.single())
            else -> error("no rule for action ${choice.action}")
        }
    }

    override fun nudged(seat: Seat): HitListEvent = Nudged(seat)

    /**
     * Every public answer narrows where the other player can be. A kill places the Hitman next to the victim; a
     * wrong Expose clears the suspect and places the Sleuth in `N[target]`; a successful Escape, or a Sleuth
     * picking a new identity, voids every clue about them. Private draws are applied when reading.
     */
    override fun learn(model: HitListModel, events: List<HitListEvent>): HitListModel {
        val board = model.board
        val hitman = model.hitman
        val sleuth = model.sleuth
        val leads = events.fold(model.leads) { leads, event ->
            when (event) {
                is Killed -> leads.near(sleuth, hitman, board, board.neighbors(event.victim), inside = true)
                    .let { if (event.sleuthHit) it.forget(sleuth) else it }
                is Escaped -> if (event.exonerated != null) leads.forget(hitman) else leads
                is Exposed -> if (event.correct) {
                    leads
                } else {
                    leads.narrow(sleuth, hitman, board) { it != event.target }
                        .near(hitman, sleuth, board, board.closedNeighbors(event.target), inside = true)
                }
                is Exonerated -> event.hitmanAdjacent?.let { leads.near(sleuth, hitman, board, board.neighbors(event.card), it) } ?: leads
                is IdentityChosen -> leads.forget(event.seat)
                else -> leads
            }
        }
        return if (leads == model.leads) model else model.copy(leads = leads)
    }

    /**
     * For each player, the suspects the other could be: the clues, limited to living suspects whose card the
     * player hasn't seen (their own cards, the discard pile, exoneration markers, the face-up target, and the
     * face-down list for a Hitman allowed to see it). The Sleuth is hunted only once they have an identity.
     */
    internal fun hunches(m: HitListModel): List<Hunch> = m.seats.flatMap { knower ->
        val target = Seat(1 - knower.index)
        if (m.secret(target).identity == null) return@flatMap emptyList()
        val mine = m.secret(knower).let { listOfNotNull(it.identity) + it.hand }
        val list = if (knower == m.hitman && m.config.hitListVisibleToHitman) m.hitList else emptyList()
        val seen = (mine + m.discard + listOfNotNull(m.target) + list).toSet()
        val possible = m.board.cells.filter { it.alive && !it.exonerated && it.id !in seen }.map(Tile::id)
        listOf(m.leads.resolve(knower, target, possible))
    }

    /** "Play again" swaps roles: the Sleuth becomes the Hitman. */
    override fun rematchConfig(state: GameState<HitListModel, HitListStep>): JsonObject =
        buildJsonObject { put("hitmanSeat", JsonPrimitive(state.model.sleuth.index)) }

    override fun project(state: GameState<HitListModel, HitListStep>, viewer: Viewer): HitListView {
        val m = state.model
        val mine = (viewer as? Viewer.Player)?.seat?.takeIf { it in m.seats }
        val seesList = mine == m.hitman && m.config.hitListVisibleToHitman
        return HitListView(
            board = BoardView.of(m.board),
            deckCount = m.deck.size,
            discard = m.discard,
            outOfPlay = m.outOfPlay,
            seats = m.seats.map { HitSeatView(it, m.roleOf(it), m.secret(it).hand.size) },
            target = m.target,
            listCount = m.hitList.size,
            struck = m.struck,
            hitList = m.hitList.takeIf { seesList },
            turn = m.turn,
            lastShift = m.lastShift,
            interrogateDeadOnBoard = m.config.interrogateDeadOnBoard,
            hitListVisibleToHitman = m.config.hitListVisibleToHitman,
            pending = state.agenda.pending?.let(PendingView::of),
            outcome = state.outcome,
            me = mine?.let { HitMeView(it, m.roleOf(it), m.secret(it).identity, m.secret(it).hand) },
            reveal = state.outcome?.let { reveal(m) },
            xray = if (viewer == Viewer.Observer) reveal(m).let { HitXray(it.seats, it.hitList, m.deck.cards, if (state.outcome == null) hunches(m) else emptyList()) } else null,
        )
    }

    override fun legalFor(view: HitListView): List<Opt> {
        val me = view.me ?: return emptyList()
        val pending = view.pending?.takeIf { it.actor == me.seat } ?: return emptyList()
        val board = view.board.toBoard()
        return when (pending.prompt) {
            // HS-6: only a living suspect can become the Sleuth's identity.
            Prompts.CHOOSE_IDENTITY, Prompts.NEW_IDENTITY ->
                listOf(PickOpt(Actions.CHOOSE_IDENTITY, me.hand.filter(board::isAlive), 1, 1))
            Prompts.EXONERATE_PLACE -> listOf(PickOpt(Actions.EXONERATE_PLACE, me.hand, 1, 1))
            Prompts.RETURN_CARD -> listOf(PickOpt(Actions.RETURN_CARD, checkNotNull(view.hitList), 1, 1))
            Prompts.COLLAPSE_MORE -> listOf(CollapseOpt(Actions.COLLAPSE, board.collapseOptions()), SimpleOpt(Actions.STOP_COLLAPSING))
            else -> turnOptions(view, board, me)
        }
    }

    private fun turnOptions(view: HitListView, board: Board, me: HitMeView): List<Opt> = buildList {
        val identity = checkNotNull(me.identity)
        board.shiftMoves(1, view.lastShift).takeIf { it.isNotEmpty() }?.let { add(ShiftOpt(Actions.SHIFT, it)) }
        board.collapseOptions().takeIf { it.isNotEmpty() }?.let { add(CollapseOpt(Actions.COLLAPSE, it)) }
        if (me.role == HitListRole.HITMAN) {
            // KI-4: living suspects only; the Hitman is not their own neighbour (HS-4).
            board.neighbors(identity).filter(board::isAlive).takeIf { it.isNotEmpty() }?.let { add(TargetOpt(Actions.KILL, it)) }
            if (view.deckCount >= ESCAPE_NEEDS) add(SimpleOpt(Actions.ESCAPE))
        } else {
            // Exposing yourself is a legal bluff, as accusing is in Shadow Duel.
            add(TargetOpt(Actions.EXPOSE, board.closedNeighbors(identity).filter(board::isAlive)))
            if (me.hand.isNotEmpty() || view.deckCount > 0) add(SimpleOpt(Actions.EXONERATE))
        }
    }

    private fun start(tx: HitTx) {
        val m = tx.model
        tx.public(GameStarted(m.hitman, m.sleuth, m.hitList.size))
        tx.toPlayer(m.hitman, YourIdentity(m.hitmanIdentity))
        revealNext(tx)
        val (cards, deck) = tx.model.deck.drawN(SLEUTH_OPENING_DRAW)
        tx.model = tx.model.copy(deck = deck, secrets = tx.model.secrets.replace(m.sleuth, PlayerSecret(hand = cards)))
        tx.public(CardsDrawn(m.sleuth, cards.size))
        tx.toPlayer(m.sleuth, YouDrew(cards))
        tx.await(m.sleuth, PendingKind.SETUP, Prompts.CHOOSE_IDENTITY)
    }

    /**
     * Turns up the next list card that is still alive, crossing off dead ones on the way (`HS-2`).
     * Returns `false` when the list ran out.
     */
    private fun revealNext(tx: HitTx): Boolean {
        val m = tx.model
        val skipped = m.hitList.takeWhile { !m.board.isAlive(it) }
        val rest = m.hitList.drop(skipped.size)
        val target = rest.firstOrNull()
        tx.model = m.copy(hitList = rest.drop(1), target = target, struck = m.struck + skipped)
        tx.public(TargetRevealed(target, skipped, tx.model.hitList.size))
        return target != null
    }

    private fun shift(tx: HitTx, seat: Seat, move: ShiftMove) {
        val m = tx.model
        tx.model = m.copy(board = m.board.shift(move), lastShift = m.board.record(move))
        tx.public(Shifted(seat, move.line, move.by))
        tx.push(EndTurn(seat))
    }

    private fun collapse(tx: HitTx, seat: Seat, choice: CollapseChoice) {
        val m = tx.model
        // KI-8: an exoneration card on a removed suspect leaves play.
        val exonerated = m.board.cells.filter(Tile::exonerated).map(Tile::id).toSet()
        tx.model = m.copy(
            board = m.board.collapse(choice.direction, choice.picks),
            outOfPlay = m.outOfPlay + choice.picks.filter { it in exonerated },
            lastShift = null,
        )
        tx.public(Collapsed(seat, choice.direction, choice.picks))
        if (tx.model.board.collapseOptions().isNotEmpty()) {
            tx.await(seat, PendingKind.SUBSTEP, Prompts.COLLAPSE_MORE)
        } else {
            tx.push(EndTurn(seat))
        }
    }

    /** HS-5: the hand card goes first, then the list moves on, then the Sleuth's identity. */
    private fun kill(tx: HitTx, seat: Seat, victim: SuspectId) {
        val m = tx.model
        val sleuth = m.secret(m.sleuth)
        val fromHand = victim in sleuth.hand
        val wasTarget = victim == m.target
        val sleuthHit = victim == sleuth.identity
        tx.model = m.copy(
            board = m.board.kill(victim),
            // A hand card, or the Sleuth's dead identity, is discarded face-up.
            discard = if (fromHand || sleuthHit) m.discard + victim else m.discard,
            secrets = m.secrets.replace(
                m.sleuth,
                PlayerSecret(sleuth.identity.takeUnless { sleuthHit }, sleuth.hand - victim),
            ),
            target = m.target.takeUnless { wasTarget },
            struck = if (wasTarget) m.struck + victim else m.struck,
            lastShift = null,
        )
        tx.public(Killed(seat, victim, fromHand, wasTarget, sleuthHit))
        if (wasTarget && !revealNext(tx)) return win(tx, m.hitman, Reasons.LIST_COMPLETE)
        if (sleuthHit) {
            val board = tx.model.board
            if (tx.model.secret(m.sleuth).hand.none(board::isAlive)) return win(tx, m.hitman, Reasons.SLEUTH_ELIMINATED)
            return tx.await(m.sleuth, PendingKind.FORCED, Prompts.NEW_IDENTITY)
        }
        tx.push(EndTurn(seat))
    }

    /** A Disguise; if it works, the deck's next card joins the end of the list face-down (`HS-3`: not on failure). */
    private fun escape(tx: HitTx, seat: Seat) {
        val m = tx.model
        val (card, deck) = m.deck.draw()
        if (m.board.isAlive(card)) {
            val old = m.hitmanIdentity
            val (listed, rest) = deck.draw()
            tx.model = m.copy(
                deck = rest,
                board = m.board.exonerate(old),
                secrets = m.secrets.replace(seat, PlayerSecret(card)),
                hitList = m.hitList + listed,
                lastShift = null,
            )
            tx.public(Escaped(seat, exonerated = old))
            tx.toPlayer(seat, YourIdentity(card))
        } else {
            tx.model = m.copy(deck = deck, discard = m.discard + card, lastShift = null)
            tx.public(Escaped(seat, discarded = card))
        }
        tx.push(EndTurn(seat))
    }

    private fun expose(tx: HitTx, seat: Seat, target: SuspectId) {
        val m = tx.model
        val correct = target == m.hitmanIdentity
        tx.model = m.copy(lastShift = null)
        tx.public(Exposed(seat, target, correct))
        when {
            correct -> win(tx, seat, Reasons.HITMAN_EXPOSED)
            m.hitList.isEmpty() -> tx.push(EndTurn(seat))
            // HS-1: with the switch on, the Hitman sees the list and picks the card that goes back.
            m.config.hitListVisibleToHitman && m.hitList.size > 1 -> tx.await(m.hitman, PendingKind.REACTION, Prompts.RETURN_CARD)
            // HS-1: nobody may look at face-down list cards, so the last one goes back.
            else -> returnCard(tx, m.hitList.last())
        }
    }

    private fun returnCard(tx: HitTx, card: SuspectId) {
        val m = tx.model
        tx.model = m.copy(hitList = m.hitList - card, deck = m.deck.putBottom(card))
        tx.public(ListCardReturned(tx.model.hitList.size))
        tx.push(EndTurn(m.sleuth))
    }

    /** Exonerate draws a card when the deck has one; it may go ahead with an empty deck if the hand isn't empty. */
    private fun drawForExonerate(tx: HitTx, seat: Seat) {
        val m = tx.model
        tx.model = m.copy(lastShift = null)
        if (!m.deck.isEmpty()) {
            val (card, deck) = m.deck.draw()
            val secret = m.secret(seat)
            tx.model = tx.model.copy(deck = deck, secrets = m.secrets.replace(seat, secret.copy(hand = secret.hand + card)))
            tx.public(CardsDrawn(seat, 1))
            tx.toPlayer(seat, YouDrew(listOf(card)))
        }
        tx.await(seat, PendingKind.SUBSTEP, Prompts.EXONERATE_PLACE)
    }

    private fun exonerate(tx: HitTx, seat: Seat, card: SuspectId) {
        val m = tx.model
        // HS-7: placing follows KI-2.
        val placement = EvidencePlacement.place(m.board, card, m.config.interrogateDeadOnBoard)
        val hitmanAdjacent = if (placement.interrogate) Queries.isNextTo(m.board, m.hitmanIdentity, card) else null
        val secret = m.secret(seat)
        tx.model = m.copy(
            board = placement.board,
            discard = if (placement.placed) m.discard else m.discard + card,
            secrets = m.secrets.replace(seat, secret.copy(hand = secret.hand - card)),
        )
        tx.public(Exonerated(seat, card, placement.placed, hitmanAdjacent))
        tx.push(EndTurn(seat))
    }

    private fun chooseIdentity(tx: HitTx, seat: Seat, card: SuspectId, prompt: String) {
        val m = tx.model
        tx.model = m.copy(secrets = m.secrets.replace(seat, PlayerSecret(card, m.secret(seat).hand - card)))
        tx.public(IdentityChosen(seat))
        tx.toPlayer(seat, YourIdentity(card))
        // At setup the Hitman then takes the first turn; after a hit, the Hitman's turn is over.
        tx.push(if (prompt == Prompts.CHOOSE_IDENTITY) BeginTurn(m.hitman) else EndTurn(m.hitman))
    }

    private fun win(tx: HitTx, winner: Seat, reason: String) {
        val outcome = Outcome(listOf(winner), reason)
        tx.finish(outcome)
        tx.public(GameOver(outcome, reveal(tx.model)))
    }

    private fun reveal(m: HitListModel): HitReveal = HitReveal(
        m.seats.map { HitSeatReveal(it, m.roleOf(it), m.secret(it).identity, m.secret(it).hand) },
        m.hitList,
    )
}
