package dev.ttaaa.precinctnoir.engine.modes.spygames

import dev.ttaaa.precinctnoir.engine.core.api.ApplyResult
import dev.ttaaa.precinctnoir.engine.core.api.Command
import dev.ttaaa.precinctnoir.engine.core.api.Rejection
import dev.ttaaa.precinctnoir.engine.core.board.ShiftRecord
import dev.ttaaa.precinctnoir.engine.core.cards.Deck
import dev.ttaaa.precinctnoir.engine.core.events.Audience
import dev.ttaaa.precinctnoir.engine.core.flow.Agenda
import dev.ttaaa.precinctnoir.engine.core.flow.GameState
import dev.ttaaa.precinctnoir.engine.core.flow.Pending
import dev.ttaaa.precinctnoir.engine.core.flow.PendingKind
import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.ids.SuspectId
import dev.ttaaa.precinctnoir.engine.core.legal.Choice
import dev.ttaaa.precinctnoir.engine.core.legal.Opt
import dev.ttaaa.precinctnoir.engine.core.rng.RngState
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.testing.BoardAscii
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

typealias SpyState = GameState<SpyRingModel, SpyRingStep>
typealias SpyResult = ApplyResult.Accepted<SpyState, SpyRingEvent>

/** A plain 5×5 city: suspect ids 0..24 in reading order, all alive. */
const val CITY = """
     0  1  2  3  4
     5  6  7  8  9
    10 11 12 13 14
    15 16 17 18 19
    20 21 22 23 24
"""

fun s(id: Int) = SuspectId(id)

fun ids(vararg values: Int) = values.map(::SuspectId)

fun seats(vararg values: Int) = values.map(::Seat)

fun config(vararg switches: Pair<String, Any>): JsonObject = buildJsonObject {
    switches.forEach { (key, value) -> put(key, if (value is Boolean) JsonPrimitive(value) else JsonPrimitive(value as Number)) }
}

/**
 * A Spy Ring position, built by hand, waiting on seat [toMove]'s decision.
 *
 * [identities] are indexed by seat. [sides] defaults to a free-for-all; the turn order interleaves the sides.
 */
fun spies(
    identities: List<Int>,
    board: String = CITY,
    sides: List<List<Int>> = identities.indices.map { listOf(it) },
    trophies: List<List<Int>> = sides.map { emptyList() },
    deck: List<Int> = emptyList(),
    removed: List<Int> = emptyList(),
    trophiesToWin: Int = 3,
    toMove: Int = 0,
    prompt: String = SpyRing.Prompts.TURN,
    kind: PendingKind = PendingKind.TURN,
    lastShift: ShiftRecord? = null,
    teamsShareIdentities: Boolean = false,
): SpyState {
    val order = (0..<sides.maxOf { it.size }).flatMap { i -> sides.mapNotNull { it.getOrNull(i) } }.map(::Seat)
    return GameState(
        actionSeq = 10,
        rng = RngState(7),
        agenda = Agenda(pending = Pending(5, Seat(toMove), kind, prompt), nextDecisionId = 6),
        model = SpyRingModel(
            config = SpyRingConfig(teamsShareIdentities = teamsShareIdentities),
            board = BoardAscii.parse(board, removed),
            deck = Deck(deck.map(::SuspectId)),
            sides = sides.zip(trophies) { members, won -> Side(members.map(::Seat), won.map(::SuspectId)) },
            order = order,
            identities = identities.map(::SuspectId),
            trophiesToWin = trophiesToWin,
            current = order.indexOf(Seat(toMove)),
            turn = 4,
            lastShift = lastShift,
        ),
    )
}

val SpyState.actor: Seat get() = checkNotNull(agenda.pending).actor

fun SpyState.options(seat: Seat = actor): List<Opt> = SpyRing.legalActions(this, Viewer.Player(seat))

inline fun <reified O : Opt> SpyState.option(action: String): O = options().filterIsInstance<O>().single { it.action == action }

fun SpyState.actions(seat: Seat = actor): List<String> = options(seat).map(Opt::action)

fun SpyState.attempt(choice: Choice, seat: Seat = actor, decisionId: Int = checkNotNull(agenda.pending).id) =
    SpyRing.apply(this, Command(seat, decisionId, choice))

/** Applies [choice] for the pending actor; it must be accepted. */
fun SpyState.act(choice: Choice): SpyResult {
    val result = attempt(choice)
    check(result is ApplyResult.Accepted) { "expected $choice to be accepted, got $result" }
    return result
}

fun SpyState.rejection(choice: Choice, seat: Seat = actor): Rejection {
    val result = attempt(choice, seat)
    check(result is ApplyResult.Rejected) { "expected $choice to be rejected, got $result" }
    return result.reason
}

val SpyResult.public: List<SpyRingEvent> get() = events.filter { it.audience == Audience.Public }.map { it.event }

fun SpyResult.privateTo(seat: Int): List<SpyRingEvent> =
    events.filter { it.audience == Audience.ToPlayer(Seat(seat)) }.map { it.event }

val SpyResult.model: SpyRingModel get() = state.model
