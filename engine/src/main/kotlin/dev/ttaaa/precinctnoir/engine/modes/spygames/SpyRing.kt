package dev.ttaaa.precinctnoir.engine.modes.spygames

import dev.ttaaa.precinctnoir.engine.core.api.ConfigOption
import dev.ttaaa.precinctnoir.engine.core.api.ConfigSpec
import dev.ttaaa.precinctnoir.engine.core.api.FlowMode
import dev.ttaaa.precinctnoir.engine.core.api.ModeSerializers
import dev.ttaaa.precinctnoir.engine.core.api.Tx
import dev.ttaaa.precinctnoir.engine.core.board.Board
import dev.ttaaa.precinctnoir.engine.core.board.ShiftMove
import dev.ttaaa.precinctnoir.engine.core.board.Tile
import dev.ttaaa.precinctnoir.engine.core.cards.Deck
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
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftChoice
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftOpt
import dev.ttaaa.precinctnoir.engine.core.legal.SimpleOpt
import dev.ttaaa.precinctnoir.engine.core.legal.TargetChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetOpt
import dev.ttaaa.precinctnoir.engine.core.persist.EngineJson
import dev.ttaaa.precinctnoir.engine.core.persist.Migration
import dev.ttaaa.precinctnoir.engine.core.rng.Rng
import dev.ttaaa.precinctnoir.engine.core.rules.Hunch
import dev.ttaaa.precinctnoir.engine.core.rules.IdentityDraw
import dev.ttaaa.precinctnoir.engine.core.rules.Leads
import dev.ttaaa.precinctnoir.engine.core.rules.Queries
import dev.ttaaa.precinctnoir.engine.core.view.BoardView
import dev.ttaaa.precinctnoir.engine.core.view.PendingView
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Caught
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Collapsed
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.GameOver
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.GameStarted
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Interrogated
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Nobody
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Nudged
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.PartnerIdentity
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Shifted
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.TurnStarted
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.YourIdentity
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingStep.BeginTurn
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingStep.EndTurn
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingStep.Start
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

private typealias SpyTx = Tx<SpyRingModel, SpyRingStep, SpyRingEvent>

/**
 * Spy Ring (internal id `spy_games`): every player is a spy hiding in the crowd, catching rivals for trophies,
 * alone or in agencies. See docs/RULES.md §3.
 *
 * The deck can't run dry: only caught spies die, their cards become trophies, so every card left in the deck is
 * a living suspect, and even the longest game (everyone one catch short of winning, then one more) needs fewer
 * cards than the deck holds. `SpyRingRulesTest` checks that bound for every table size.
 */
object SpyRing : FlowMode<SpyRingModel, SpyRingStep, SpyRingEvent, SpyRingView>() {

    /** Pending-decision prompts (public i18n keys). */
    object Prompts {
        const val TURN = "turn"
        const val COLLAPSE_MORE = "collapse_more"
    }

    object Actions {
        const val SHIFT = CommonActions.SHIFT
        const val COLLAPSE = CommonActions.COLLAPSE
        const val STOP_COLLAPSING = CommonActions.STOP_COLLAPSING
        const val CATCH = "catch"
        const val INTERROGATE = "interrogate"
    }

    object Reasons {
        const val TROPHIES = "trophies"
    }

    override val id: String = "spy_games"
    override val schemaVersion: Int = 2
    override val players: IntRange = 3..9
    override val configSpec: ConfigSpec = ConfigSpec(
        listOf(
            ConfigOption.Toggle("teamsShareIdentities", default = false),
            ConfigOption.Toggle("sevenPlayers", default = false),
            ConfigOption.Toggle("forceFreeForAll", default = false),
        ),
    )
    override val serializers = ModeSerializers(
        SpyRingModel.serializer(),
        SpyRingStep.serializer(),
        SpyRingEvent.serializer(),
        SpyRingView.serializer(),
    )

    /** v2 added `leads`; a game saved before has learned nothing yet, which its default says. */
    override val migrations: List<Migration> = listOf(Migration(1) { it })

    /** 5×5 for 3–4 spies, 6×6 for 5–6, 7×7 for 7–9. */
    fun citySize(players: Int): Int = when {
        players <= 4 -> 5
        players <= 6 -> 6
        else -> 7
    }

    /** Spies per agency: 2 at 6 or 8 players, 3 at 9, otherwise 1 (free-for-all). */
    fun agencySize(players: Int, config: SpyRingConfig): Int = when {
        config.forceFreeForAll -> 1 // SP-6
        players == 9 -> 3
        players == 6 || players == 8 -> 2
        else -> 1
    }

    /** 4 for a 3-spy free-for-all or agencies of 3, otherwise 3. */
    fun trophiesToWin(players: Int, agencySize: Int): Int = if (agencySize == 3 || (agencySize == 1 && players == 3)) 4 else 3

    /** `SP-1`: 7 spies only with the `sevenPlayers` variant. */
    override fun allowsPlayers(players: Int, config: JsonObject): Boolean =
        players in this.players && (players != 7 || settings(config).sevenPlayers)

    /** Agencies are dealt from the room, so the same room keeps the same agencies. */
    override fun tableConfig(tableKey: Long): JsonObject = buildJsonObject { put("teamSeed", JsonPrimitive(tableKey)) }

    override fun begin(players: Int, config: JsonObject, rng: Rng): SpyRingModel {
        val settings = settings(config)
        val size = citySize(players)
        val suspects = rng.shuffled((0..<Roster.SIZE).map(::SuspectId)).take(size * size)
        val (identities, deck) = Deck(rng.shuffled(suspects)).drawN(players)
        val seats = (0..<players).map(::Seat)
        val agency = agencySize(players, settings)
        val sides = if (agency == 1) {
            seats.map { Side(listOf(it)) }
        } else {
            val dealer = settings.teamSeed?.let(Rng::seeded) ?: rng
            dealer.shuffled(seats).chunked(agency).map { members -> Side(members.sortedBy(Seat::index)) }
        }
        // Agencies sit interleaved around the table, so turns alternate between them.
        val order = (0..<agency).flatMap { i -> sides.map { it.seats[i] } }
        return SpyRingModel(
            config = settings,
            board = Board.of(size, size, suspects),
            deck = deck,
            sides = sides,
            order = order,
            identities = identities,
            trophiesToWin = trophiesToWin(players, agency),
            current = rng.nextInt(players),
        )
    }

    override fun firstSteps(model: SpyRingModel): List<SpyRingStep> = listOf(Start, BeginTurn)

    override fun run(tx: SpyTx, step: SpyRingStep) {
        val m = tx.model
        when (step) {
            Start -> {
                tx.public(GameStarted(m.sides.map(Side::seats), m.order, m.trophiesToWin))
                m.seats.forEach { tellIdentity(tx, it, m.identity(it)) }
            }
            BeginTurn -> {
                val seat = m.order[m.current]
                tx.public(TurnStarted(seat, m.turn))
                tx.await(seat, PendingKind.TURN, Prompts.TURN)
            }
            EndTurn -> {
                tx.model = m.copy(turn = m.turn + 1, current = (m.current + 1) % m.order.size)
                tx.push(BeginTurn)
            }
        }
    }

    override fun resolve(tx: SpyTx, pending: Pending, choice: Choice) {
        val seat = pending.actor
        when (choice.action) {
            Actions.SHIFT -> shift(tx, seat, (choice as ShiftChoice).let { ShiftMove(it.line, it.by) })
            Actions.COLLAPSE -> collapse(tx, seat, choice as CollapseChoice)
            Actions.STOP_COLLAPSING -> tx.push(EndTurn)
            Actions.CATCH -> catch(tx, seat, (choice as TargetChoice).target)
            Actions.INTERROGATE -> interrogate(tx, seat, (choice as TargetChoice).target)
            else -> error("no rule for action ${choice.action}")
        }
    }

    override fun nudged(seat: Seat): SpyRingEvent = Nudged(seat)

    /**
     * Every public answer narrows where spies can be, for every spy listening. A catch places the catcher next
     * to the suspect; "nobody" clears it of every rival of the catcher (a partner may still be there, `SP-2`);
     * a caught spy starts afresh. An interrogation places everyone listed in `N[T]` and everyone else outside.
     */
    override fun learn(model: SpyRingModel, events: List<SpyRingEvent>): SpyRingModel {
        val board = model.board
        val seats = model.seats
        fun Leads.forAll(targets: (Seat) -> Boolean, clue: Leads.(knower: Seat, target: Seat) -> Leads): Leads =
            seats.fold(this) { outer, knower ->
                seats.filter { it != knower && targets(it) }.fold(outer) { l, target -> l.clue(knower, target) }
            }
        val leads = events.fold(model.leads) { leads, event ->
            when (event) {
                is Caught -> leads
                    .forAll({ it == event.seat }) { k, t -> near(k, t, board, board.neighbors(event.target), inside = true) }
                    .forget(event.caught)
                is Nobody -> {
                    val side = model.sideOf(event.seat)
                    leads
                        .forAll({ it == event.seat }) { k, t -> near(k, t, board, board.neighbors(event.target), inside = true) }
                        .forAll({ model.sideOf(it) != side }) { k, t -> narrow(k, t, board) { it != event.target } }
                }
                is Interrogated -> {
                    val around = board.closedNeighbors(event.target)
                    leads.forAll({ true }) { k, t -> near(k, t, board, around, inside = t in event.hands) }
                }
                else -> leads
            }
        }
        return if (leads == model.leads) model else model.copy(leads = leads)
    }

    /**
     * For each spy and each other spy, the suspects the other could be: the clues, limited to living suspects
     * whose card the spy hasn't seen (their own identity, partners' when the agency shares them, the discard
     * pile and the trophies). A partner whose identity is shared is known exactly.
     */
    internal fun hunches(m: SpyRingModel): List<Hunch> = m.seats.flatMap { knower ->
        val shared = if (m.config.teamsShareIdentities) m.partners(knower) else emptyList()
        val seen = (listOf(m.identity(knower)) + shared.map(m::identity) + m.discard + m.sides.flatMap(Side::trophies)).toSet()
        val possible = m.board.cells.filter { it.alive && it.id !in seen }.map(Tile::id)
        (m.seats - knower).map { target ->
            if (target in shared) Hunch(knower, target, listOf(m.identity(target))) else m.leads.resolve(knower, target, possible)
        }
    }

    override fun teamOf(state: GameState<SpyRingModel, SpyRingStep>, seat: Seat): Int? =
        state.model.takeIf { it.teamPlay }?.sideOf(seat)

    override fun project(state: GameState<SpyRingModel, SpyRingStep>, viewer: Viewer): SpyRingView {
        val m = state.model
        val mine = (viewer as? Viewer.Player)?.seat?.takeIf { it in m.seats }
        return SpyRingView(
            board = BoardView.of(m.board),
            deckCount = m.deck.size,
            discard = m.discard,
            sides = m.sides.map { SpySideView(it.seats, it.trophies) },
            teamPlay = m.teamPlay,
            order = m.order,
            trophiesToWin = m.trophiesToWin,
            turn = m.turn,
            lastShift = m.lastShift,
            teamsShareIdentities = m.config.teamsShareIdentities,
            pending = state.agenda.pending?.let(PendingView::of),
            outcome = state.outcome,
            me = mine?.let { me(m, it) },
            reveal = state.outcome?.let { SpyReveal(m.identities) },
            xray = if (viewer == Viewer.Observer) SpyXray(m.identities, m.deck.cards, if (state.outcome == null) hunches(m) else emptyList()) else null,
        )
    }

    override fun legalFor(view: SpyRingView): List<Opt> {
        val me = view.me ?: return emptyList()
        val pending = view.pending?.takeIf { it.actor == me.seat } ?: return emptyList()
        val board = view.board.toBoard()
        if (pending.prompt == Prompts.COLLAPSE_MORE) {
            return listOf(CollapseOpt(Actions.COLLAPSE, board.collapseOptions()), SimpleOpt(Actions.STOP_COLLAPSING))
        }
        return buildList {
            // Three or more spies stand on living suspects, so some line is at least 2 long: a shift always exists.
            add(ShiftOpt(Actions.SHIFT, board.shiftMoves(1, view.lastShift)))
            board.collapseOptions().takeIf { it.isNotEmpty() }?.let { add(CollapseOpt(Actions.COLLAPSE, it)) }
            // SP-2 / SP-3: every living neighbour, partners included; never yourself.
            board.neighbors(me.identity).filter(board::isAlive).takeIf { it.isNotEmpty() }?.let { add(TargetOpt(Actions.CATCH, it)) }
            add(TargetOpt(Actions.INTERROGATE, board.closedNeighbors(me.identity)))
        }
    }

    private fun settings(config: JsonObject): SpyRingConfig = EngineJson.decodeFromJsonElement(SpyRingConfig.serializer(), config)

    private fun me(m: SpyRingModel, seat: Seat): SpyMeView = SpyMeView(
        seat = seat,
        side = m.sideOf(seat),
        identity = m.identity(seat),
        partners = m.partners(seat).map { SpyPartnerView(it, m.identity(it).takeIf { m.config.teamsShareIdentities }) },
    )

    /** Tells [seat] their identity, and their partners too when the agency shares identities. */
    private fun tellIdentity(tx: SpyTx, seat: Seat, card: SuspectId) {
        tx.toPlayer(seat, YourIdentity(card))
        if (tx.model.config.teamsShareIdentities) tx.model.partners(seat).forEach { tx.toPlayer(it, PartnerIdentity(seat, card)) }
    }

    private fun shift(tx: SpyTx, seat: Seat, move: ShiftMove) {
        val m = tx.model
        tx.model = m.copy(board = m.board.shift(move), lastShift = m.board.record(move))
        tx.public(Shifted(seat, move.line, move.by))
        tx.push(EndTurn)
    }

    private fun collapse(tx: SpyTx, seat: Seat, choice: CollapseChoice) {
        val m = tx.model
        tx.model = m.copy(board = m.board.collapse(choice.direction, choice.picks), lastShift = null)
        tx.public(Collapsed(seat, choice.direction, choice.picks))
        if (tx.model.board.collapseOptions().isNotEmpty()) {
            tx.await(seat, PendingKind.SUBSTEP, Prompts.COLLAPSE_MORE)
        } else {
            tx.push(EndTurn)
        }
    }

    private fun catch(tx: SpyTx, seat: Seat, target: SuspectId) {
        val m = tx.model
        val side = m.sideOf(seat)
        // SP-2: a partner never answers, so catching one looks exactly like a miss.
        val caught = m.seats.firstOrNull { m.identity(it) == target }?.takeIf { m.sideOf(it) != side }
        if (caught == null) {
            tx.model = m.copy(lastShift = null)
            tx.public(Nobody(seat, target))
            tx.push(EndTurn)
            return
        }
        val board = m.board.kill(target)
        val draw = IdentityDraw.drawLiving(m.deck, board)
        val fresh = checkNotNull(draw.identity) { "the deck ran dry, which the trophy limits rule out" }
        val sides = m.sides.toMutableList().also { it[side] = it[side].copy(trophies = it[side].trophies + target) }
        tx.model = m.copy(
            board = board,
            deck = draw.deck,
            discard = m.discard + draw.skipped,
            sides = sides,
            identities = m.identities.toMutableList().also { it[caught.index] = fresh },
            lastShift = null,
        )
        val trophies = sides[side].trophies.size
        tx.public(Caught(seat, target, caught, trophies, draw.skipped))
        tellIdentity(tx, caught, fresh)
        if (trophies >= m.trophiesToWin) win(tx, side) else tx.push(EndTurn)
    }

    private fun interrogate(tx: SpyTx, seat: Seat, target: SuspectId) {
        val m = tx.model
        tx.model = m.copy(lastShift = null)
        tx.public(Interrogated(seat, target, Queries.seatsAround(m.board, m.seats.map { it to m.identity(it) }, target)))
        tx.push(EndTurn)
    }

    private fun win(tx: SpyTx, side: Int) {
        val m = tx.model
        val outcome = Outcome(m.sides[side].seats, Reasons.TROPHIES)
        tx.finish(outcome)
        tx.public(GameOver(outcome, SpyReveal(m.identities)))
    }
}
