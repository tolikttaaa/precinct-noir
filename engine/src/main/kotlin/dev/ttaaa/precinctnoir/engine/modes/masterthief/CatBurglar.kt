package dev.ttaaa.precinctnoir.engine.modes.masterthief

import dev.ttaaa.precinctnoir.engine.core.api.ConfigOption
import dev.ttaaa.precinctnoir.engine.core.api.ConfigSpec
import dev.ttaaa.precinctnoir.engine.core.api.FlowMode
import dev.ttaaa.precinctnoir.engine.core.api.ModeSerializers
import dev.ttaaa.precinctnoir.engine.core.api.Tx
import dev.ttaaa.precinctnoir.engine.core.board.Board
import dev.ttaaa.precinctnoir.engine.core.board.Officer
import dev.ttaaa.precinctnoir.engine.core.board.ShiftMove
import dev.ttaaa.precinctnoir.engine.core.board.Tile
import dev.ttaaa.precinctnoir.engine.core.board.TokenKind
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
import dev.ttaaa.precinctnoir.engine.core.rules.Hunch
import dev.ttaaa.precinctnoir.engine.core.view.BoardView
import dev.ttaaa.precinctnoir.engine.core.view.PendingView
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Accused
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.CardsDrawn
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Disguised
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Dismissed
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.GameOver
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.GameStarted
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Grabbed
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.IdentityChosen
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Nudged
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.OfficersPosted
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Shifted
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Stole
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.SwornIn
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.TurnStarted
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.YouDrew
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.YourIdentity
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.YourOfficer
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarStep.BeginTurn
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarStep.DealThief
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarStep.EndTurn
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarStep.Start
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

private typealias CatTx = Tx<CatBurglarModel, CatBurglarStep, CatBurglarEvent>

/**
 * Cat Burglar (internal id `master_thief`): a Master Thief robs the whole city while the Police Chief hunts them with
 * one plainclothes and two uniformed officers. See docs/RULES.md §5.
 */
object CatBurglar : FlowMode<CatBurglarModel, CatBurglarStep, CatBurglarEvent, CatBurglarView>() {
    const val SIZE = 5
    const val THIEF_DRAW = 3
    const val UNIFORMED = 2

    /** Pending-decision prompts (public i18n keys). */
    object Prompts {
        const val CHOOSE_OFFICER = "choose_officer"
        const val CHOOSE_IDENTITY = "choose_identity"
        const val TURN = "turn"
        const val DISMISS = "dismiss"
        const val FREE_GRAB = "free_grab"
    }

    object Actions {
        const val SHIFT = CommonActions.SHIFT
        const val STEAL = "steal"
        const val DISGUISE = "disguise"
        const val ACCUSE = "accuse"
        const val SWEAR_IN = "swear_in"
        const val CHOOSE_OFFICER = "choose_officer"
        const val CHOOSE_IDENTITY = "choose_identity"
        const val DISMISS = "dismiss"
        const val GRAB = "grab"
    }

    object Reasons {
        const val ALL_STOLEN = "all_stolen"
        const val THIEF_CAUGHT = "thief_caught"
        const val MATCH_WON = "match_won"
        const val MATCH_DRAWN = "match_drawn"
    }

    override val id: String = "master_thief"
    override val schemaVersion: Int = 1
    override val players: IntRange = 2..2
    override val configSpec: ConfigSpec = ConfigSpec(
        listOf(
            ConfigOption.Toggle("chiefChoosesOfficers", default = false),
            ConfigOption.Toggle("matchPlay", default = false),
        ),
    )
    override val serializers = ModeSerializers(
        CatBurglarModel.serializer(),
        CatBurglarStep.serializer(),
        CatBurglarEvent.serializer(),
        CatBurglarView.serializer(),
    )
    override val migrations: List<Migration> = emptyList()

    override fun begin(players: Int, config: JsonObject, rng: Rng): CatBurglarModel {
        val settings = EngineJson.decodeFromJsonElement(CatBurglarConfig.serializer(), config)
        settings.thiefSeat?.let { require(it in 0..1) { "thiefSeat must be 0 or 1, got $it" } }
        // The second game of a match goes on only while the switch is still on.
        val firstGame = settings.firstGame?.takeIf { settings.matchPlay }
        firstGame?.let { require(it.thief in 0..1 && it.stolen in 0..SIZE * SIZE) { "bad first game $it" } }
        val suspects = rng.shuffled((0..<Roster.SIZE).map(::SuspectId)).take(SIZE * SIZE)
        val thief = Seat(firstGame?.let { 1 - it.thief } ?: settings.thiefSeat ?: rng.nextInt(2))
        return CatBurglarModel(
            config = settings,
            thief = thief,
            board = Board(SIZE, SIZE, suspects.map { Tile(it, tokens = listOf(TokenKind.TREASURE)) }),
            deck = Deck(rng.shuffled(suspects)),
            secrets = List(2) { PlayerSecret() },
            firstGame = firstGame,
        )
    }

    override fun firstSteps(model: CatBurglarModel): List<CatBurglarStep> = listOf(Start)

    override fun run(tx: CatTx, step: CatBurglarStep) {
        when (step) {
            Start -> start(tx)
            DealThief -> dealThief(tx)
            is BeginTurn -> {
                tx.public(TurnStarted(step.seat, tx.model.turn))
                tx.await(step.seat, PendingKind.TURN, Prompts.TURN)
            }
            is EndTurn -> {
                tx.model = tx.model.copy(turn = tx.model.turn + 1)
                tx.push(BeginTurn(if (step.seat == tx.model.thief) tx.model.chief else tx.model.thief))
            }
        }
    }

    override fun resolve(tx: CatTx, pending: Pending, choice: Choice) {
        val seat = pending.actor
        when (choice.action) {
            Actions.SHIFT -> shift(tx, seat, (choice as ShiftChoice).let { ShiftMove(it.line, it.by) })
            Actions.STEAL -> steal(tx, seat, (choice as TargetChoice).target)
            Actions.DISGUISE -> disguise(tx, seat, (choice as PickChoice).cards.single())
            Actions.ACCUSE -> accuse(tx, seat, (choice as TargetChoice).target)
            Actions.SWEAR_IN -> swearIn(tx, seat)
            Actions.DISMISS -> dismiss(tx, seat, (choice as PickChoice).cards.single())
            Actions.GRAB -> grab(tx, seat, (choice as TargetChoice).target)
            Actions.CHOOSE_OFFICER -> chooseOfficer(tx, seat, (choice as PickChoice).cards.single())
            Actions.CHOOSE_IDENTITY -> chooseIdentity(tx, seat, (choice as PickChoice).cards.single())
            else -> error("no rule for action ${choice.action}")
        }
    }

    override fun nudged(seat: Seat): CatBurglarEvent = Nudged(seat)

    /**
     * A steal places the Thief in `N[victim]`; a quick disguise or the first pick voids every clue about them; a
     * wrong accusation clears its suspect. An accusation also tells the Thief about the plainclothes officer when no
     * uniformed officer could have made it: the officer is then in `N[target]`. A free grab says nothing.
     */
    override fun learn(model: CatBurglarModel, events: List<CatBurglarEvent>): CatBurglarModel {
        val board = model.board
        val thief = model.thief
        val chief = model.chief
        val leads = events.fold(model.leads) { leads, event ->
            when (event) {
                is Stole -> leads.near(chief, thief, board, board.closedNeighbors(event.from), inside = true)
                // Only the Thief picks an identity; the Chief's plainclothes officer is posted, not chosen in public.
                is Disguised, is IdentityChosen -> leads.forget(thief)
                is Accused -> {
                    val byUniform = model.uniformed.any { event.target in board.closedNeighbors(it) }
                    val cleared = leads.narrow(chief, thief, board) { it != event.target }
                    if (byUniform) cleared else cleared.near(thief, chief, board, board.closedNeighbors(event.target), inside = true)
                }
                else -> leads
            }
        }
        return if (leads == model.leads) model else model.copy(leads = leads)
    }

    /**
     * For each player, the suspects the other could be: the clues, limited to suspects whose card the player hasn't
     * seen (their own cards, the discard pile) and who aren't uniformed officers. A player is hunted only once they
     * have an identity.
     */
    internal fun hunches(m: CatBurglarModel): List<Hunch> = m.seats.flatMap { knower ->
        val target = Seat(1 - knower.index)
        if (m.secret(target).identity == null) return@flatMap emptyList()
        val seen = (m.secret(knower).let { listOfNotNull(it.identity) + it.hand } + m.discard + m.uniformed).toSet()
        listOf(m.leads.resolve(knower, target, m.board.suspects.filter { it !in seen }))
    }

    /** "Play again" swaps roles. In match play, the first game's haul rides along to the second. */
    override fun rematchConfig(state: GameState<CatBurglarModel, CatBurglarStep>): JsonObject {
        val m = state.model
        return buildJsonObject {
            put("thiefSeat", JsonPrimitive(m.chief.index))
            if (m.config.matchPlay && m.firstGame == null) {
                put("firstGame", EngineJson.encodeToJsonElement(FirstGame.serializer(), FirstGame(m.thief.index, m.stolen)))
            }
        }
    }

    override fun project(state: GameState<CatBurglarModel, CatBurglarStep>, viewer: Viewer): CatBurglarView {
        val m = state.model
        val mine = (viewer as? Viewer.Player)?.seat?.takeIf { it in m.seats }
        return CatBurglarView(
            board = BoardView.of(m.board),
            deckCount = m.deck.size,
            discard = m.discard,
            seats = m.seats.map { CatSeatView(it, m.roleOf(it), m.secret(it).hand.size) },
            stolen = m.stolen,
            treasureTotal = m.board.cells.size,
            turn = m.turn,
            lastShift = m.lastShift,
            chiefChoosesOfficers = m.config.chiefChoosesOfficers,
            matchPlay = m.config.matchPlay,
            game = gameNumber(m),
            firstGame = m.firstGame,
            pending = state.agenda.pending?.let(PendingView::of),
            outcome = state.outcome,
            me = mine?.let { CatMeView(it, m.roleOf(it), m.secret(it).identity, m.secret(it).hand) },
            reveal = state.outcome?.let { reveal(m) },
            xray = if (viewer == Viewer.Observer) {
                CatXray(reveal(m).seats, m.deck.cards, if (state.outcome == null) hunches(m) else emptyList())
            } else {
                null
            },
        )
    }

    override fun legalFor(view: CatBurglarView): List<Opt> {
        val me = view.me ?: return emptyList()
        val pending = view.pending?.takeIf { it.actor == me.seat } ?: return emptyList()
        val board = view.board.toBoard()
        return when (pending.prompt) {
            Prompts.CHOOSE_OFFICER -> listOf(PickOpt(Actions.CHOOSE_OFFICER, me.hand, 1, 1))
            Prompts.CHOOSE_IDENTITY -> listOf(PickOpt(Actions.CHOOSE_IDENTITY, me.hand, 1, 1))
            Prompts.DISMISS -> listOf(PickOpt(Actions.DISMISS, uniformed(board), 1, 1))
            Prompts.FREE_GRAB -> listOf(TargetOpt(Actions.GRAB, withTreasure(board, board.suspects)))
            else -> turnOptions(view, board, me)
        }
    }

    private fun turnOptions(view: CatBurglarView, board: Board, me: CatMeView): List<Opt> = buildList {
        val identity = checkNotNull(me.identity)
        // A 5×5 city always has a shift that isn't the instant undo.
        add(ShiftOpt(Actions.SHIFT, board.shiftMoves(1, view.lastShift)))
        if (me.role == CatRole.THIEF) {
            withTreasure(board, board.closedNeighbors(identity)).takeIf { it.isNotEmpty() }?.let { add(TargetOpt(Actions.STEAL, it)) }
            // Re-picking the active identity is allowed and looks the same to everyone.
            add(PickOpt(Actions.DISGUISE, listOf(identity) + me.hand, 1, 1))
        } else {
            add(TargetOpt(Actions.ACCUSE, accusable(board, identity)))
            if (view.deckCount > 0) add(SimpleOpt(Actions.SWEAR_IN))
        }
    }

    /** Anyone in `N[plainclothes]` or in `N[a uniformed officer]`, in board order. */
    private fun accusable(board: Board, plainclothes: SuspectId): List<SuspectId> {
        val reach = (listOf(plainclothes) + uniformed(board)).flatMap(board::closedNeighbors).toSet()
        return board.suspects.filter { it in reach }
    }

    private fun uniformed(board: Board): List<SuspectId> = board.cells.filter { it.officer != null }.map(Tile::id)

    private fun withTreasure(board: Board, among: List<SuspectId>): List<SuspectId> =
        among.filter { board.tile(it)!!.has(TokenKind.TREASURE) }

    private fun gameNumber(m: CatBurglarModel): Int? = when {
        !m.config.matchPlay -> null
        m.firstGame == null -> 1
        else -> 2
    }

    private fun start(tx: CatTx) {
        val m = tx.model
        tx.public(GameStarted(m.thief, m.chief, gameNumber(m)))
        if (m.config.chiefChoosesOfficers) {
            val (cards, deck) = m.deck.drawN(1 + UNIFORMED)
            tx.model = m.copy(deck = deck, secrets = m.secrets.replace(m.chief, PlayerSecret(hand = cards)))
            tx.public(CardsDrawn(m.chief, cards.size))
            tx.toPlayer(m.chief, YouDrew(cards))
            tx.await(m.chief, PendingKind.SETUP, Prompts.CHOOSE_OFFICER)
        } else {
            // MT-1: the first card drawn is the plainclothes officer.
            val (plainclothes, rest) = m.deck.draw()
            val (officers, deck) = rest.drawN(UNIFORMED)
            tx.model = m.copy(deck = deck)
            post(tx, plainclothes, officers)
            tx.push(DealThief)
        }
    }

    private fun chooseOfficer(tx: CatTx, seat: Seat, card: SuspectId) {
        post(tx, card, tx.model.secret(seat).hand - card)
        tx.push(DealThief)
    }

    private fun post(tx: CatTx, plainclothes: SuspectId, officers: List<SuspectId>) {
        val m = tx.model
        tx.model = m.copy(
            board = officers.fold(m.board) { board, officer -> board.setOfficer(officer, Officer()) },
            secrets = m.secrets.replace(m.chief, PlayerSecret(plainclothes)),
        )
        tx.public(OfficersPosted(m.chief, officers))
        tx.toPlayer(m.chief, YourOfficer(plainclothes))
    }

    private fun dealThief(tx: CatTx) {
        val m = tx.model
        val (cards, deck) = m.deck.drawN(THIEF_DRAW)
        tx.model = m.copy(deck = deck, secrets = m.secrets.replace(m.thief, PlayerSecret(hand = cards)))
        tx.public(CardsDrawn(m.thief, cards.size))
        tx.toPlayer(m.thief, YouDrew(cards))
        tx.await(m.thief, PendingKind.SETUP, Prompts.CHOOSE_IDENTITY)
    }

    private fun chooseIdentity(tx: CatTx, seat: Seat, card: SuspectId) {
        val m = tx.model
        tx.model = m.copy(secrets = m.secrets.replace(seat, PlayerSecret(card, m.secret(seat).hand - card)))
        tx.public(IdentityChosen(seat))
        tx.toPlayer(seat, YourIdentity(card))
        tx.push(BeginTurn(seat))
    }

    private fun shift(tx: CatTx, seat: Seat, move: ShiftMove) {
        val m = tx.model
        tx.model = m.copy(board = m.board.shift(move), lastShift = m.board.record(move))
        tx.public(Shifted(seat, move.line, move.by))
        tx.push(EndTurn(seat))
    }

    private fun steal(tx: CatTx, seat: Seat, from: SuspectId) {
        val m = tx.model
        tx.model = m.copy(board = m.board.removeToken(from, TokenKind.TREASURE), lastShift = null)
        tx.public(Stole(seat, from, tx.model.stolen))
        if (!allStolen(tx)) tx.push(EndTurn(seat))
    }

    /** A quick disguise: every card goes back to the hand, and the picked one becomes the active identity. */
    private fun disguise(tx: CatTx, seat: Seat, card: SuspectId) {
        val m = tx.model
        val all = listOfNotNull(m.thiefIdentity) + m.secret(seat).hand
        tx.model = m.copy(secrets = m.secrets.replace(seat, PlayerSecret(card, all - card)), lastShift = null)
        tx.public(Disguised(seat))
        tx.toPlayer(seat, YourIdentity(card))
        tx.push(EndTurn(seat))
    }

    /** MT-2: only the active identity can be arrested; cards in the Thief's hand are safe. */
    private fun accuse(tx: CatTx, seat: Seat, target: SuspectId) {
        val m = tx.model
        val correct = target == m.thiefIdentity
        tx.model = m.copy(lastShift = null)
        tx.public(Accused(seat, target, correct))
        if (correct) finish(tx, Outcome(listOf(seat), Reasons.THIEF_CAUGHT)) else tx.push(EndTurn(seat))
    }

    private fun swearIn(tx: CatTx, seat: Seat) {
        val m = tx.model
        val (officer, deck) = m.deck.draw()
        tx.model = m.copy(deck = deck, board = m.board.setOfficer(officer, Officer()), lastShift = null)
        tx.public(SwornIn(seat, officer))
        tx.await(seat, PendingKind.SUBSTEP, Prompts.DISMISS)
    }

    private fun dismiss(tx: CatTx, seat: Seat, officer: SuspectId) {
        val m = tx.model
        tx.model = m.copy(board = m.board.setOfficer(officer, null), discard = m.discard + officer)
        tx.public(Dismissed(seat, officer))
        tx.await(m.thief, PendingKind.FORCED, Prompts.FREE_GRAB)
    }

    /** MT-3: the free grab is not a turn, and the shift made before the swearing-in is still forgotten. */
    private fun grab(tx: CatTx, seat: Seat, from: SuspectId) {
        val m = tx.model
        tx.model = m.copy(board = m.board.removeToken(from, TokenKind.TREASURE))
        tx.public(Grabbed(seat, from, tx.model.stolen))
        if (!allStolen(tx)) tx.push(EndTurn(m.chief))
    }

    private fun allStolen(tx: CatTx): Boolean {
        val m = tx.model
        if (m.stolen < m.board.cells.size) return false
        finish(tx, Outcome(listOf(m.thief), Reasons.ALL_STOLEN))
        return true
    }

    /** Ends the game; the second game of a match also ends the match, won by whoever stole more. */
    private fun finish(tx: CatTx, game: Outcome) {
        val m = tx.model
        // The Chief of this game was the Thief of the first, if there was one.
        val hauls = m.seats.map { if (it == m.thief) m.stolen else m.firstGame?.stolen ?: 0 }
        val outcome = when {
            m.firstGame == null -> game
            hauls[0] == hauls[1] -> Outcome(emptyList(), Reasons.MATCH_DRAWN)
            else -> Outcome(listOf(Seat(if (hauls[0] > hauls[1]) 0 else 1)), Reasons.MATCH_WON)
        }
        tx.finish(outcome)
        tx.public(GameOver(outcome, game, reveal(m), hauls.takeIf { m.config.matchPlay }))
    }

    private fun reveal(m: CatBurglarModel): CatReveal =
        CatReveal(m.seats.map { CatSeatReveal(it, m.roleOf(it), m.secret(it).identity, m.secret(it).hand) })
}
