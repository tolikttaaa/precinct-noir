package dev.ttaaa.precinctnoir.engine.modes.masterthief

import dev.ttaaa.precinctnoir.engine.core.api.ApplyResult
import dev.ttaaa.precinctnoir.engine.core.api.Command
import dev.ttaaa.precinctnoir.engine.core.api.Rejection
import dev.ttaaa.precinctnoir.engine.core.board.ShiftRecord
import dev.ttaaa.precinctnoir.engine.core.cards.Deck
import dev.ttaaa.precinctnoir.engine.core.cards.PlayerSecret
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

typealias CatState = GameState<CatBurglarModel, CatBurglarStep>
typealias CatResult = ApplyResult.Accepted<CatState, CatBurglarEvent>

/** In hand-built positions seat 0 is the Thief and seat 1 the Chief. */
val THIEF = Seat(0)
val CHIEF = Seat(1)

/**
 * A 5×5 city with treasure everywhere (`T`) and uniformed officers on 0 and 24 (`o`): suspect ids 0..24 in reading
 * order.
 */
const val CITY = """
     0oT  1T  2T  3T  4T
     5T   6T  7T  8T  9T
    10T  11T 12T 13T 14T
    15T  16T 17T 18T 19T
    20T  21T 22T 23T 24oT
"""

fun s(id: Int) = SuspectId(id)

fun ids(vararg values: Int) = values.map(::SuspectId)

/**
 * A Cat Burglar position, built by hand, waiting on [toMove]'s decision.
 *
 * Board notation is [BoardAscii]. Defaults describe an ordinary mid-game Thief turn: the Thief is 12 (the middle)
 * with 6 and 18 in hand, the plainclothes officer is 2, and the deck holds 20, 21.
 */
fun cat(
    board: String = CITY,
    thief: Int? = 12,
    hand: List<Int> = listOf(6, 18),
    plainclothes: Int? = 2,
    chiefHand: List<Int> = emptyList(),
    deck: List<Int> = listOf(20, 21),
    discard: List<Int> = emptyList(),
    turn: Int = 3,
    toMove: Seat = THIEF,
    prompt: String = CatBurglar.Prompts.TURN,
    kind: PendingKind = PendingKind.TURN,
    lastShift: ShiftRecord? = null,
    config: CatBurglarConfig = CatBurglarConfig(),
    firstGame: FirstGame? = null,
): CatState = GameState(
    actionSeq = 10,
    rng = RngState(7),
    agenda = Agenda(pending = Pending(5, toMove, kind, prompt), nextDecisionId = 6),
    model = CatBurglarModel(
        config = config,
        thief = THIEF,
        board = BoardAscii.parse(board),
        deck = Deck(deck.map(::SuspectId)),
        discard = discard.map(::SuspectId),
        secrets = listOf(
            PlayerSecret(thief?.let(::SuspectId), hand.map(::SuspectId)),
            PlayerSecret(plainclothes?.let(::SuspectId), chiefHand.map(::SuspectId)),
        ),
        firstGame = firstGame,
        turn = turn,
        lastShift = lastShift,
    ),
)

/** [CITY] with treasure left only on [left]. */
fun cityWithTreasureOn(vararg left: Int): String = CITY.replace(Regex("(\\d+)(o?)T")) { m ->
    val id = m.groupValues[1].toInt()
    m.groupValues[1] + m.groupValues[2] + if (id in left) "T" else ""
}

val CatState.actor: Seat get() = checkNotNull(agenda.pending).actor

fun CatState.options(seat: Seat = actor): List<Opt> = CatBurglar.legalActions(this, Viewer.Player(seat))

inline fun <reified O : Opt> CatState.option(action: String): O = options().filterIsInstance<O>().single { it.action == action }

fun CatState.actions(seat: Seat = actor): List<String> = options(seat).map(Opt::action)

fun CatState.attempt(choice: Choice, seat: Seat = actor, decisionId: Int = checkNotNull(agenda.pending).id) =
    CatBurglar.apply(this, Command(seat, decisionId, choice))

/** Applies [choice] for the pending actor; it must be accepted. */
fun CatState.act(choice: Choice): CatResult {
    val result = attempt(choice)
    check(result is ApplyResult.Accepted) { "expected $choice to be accepted, got $result" }
    return result
}

fun CatState.rejection(choice: Choice, seat: Seat = actor): Rejection {
    val result = attempt(choice, seat)
    check(result is ApplyResult.Rejected) { "expected $choice to be rejected, got $result" }
    return result.reason
}

val CatResult.public: List<CatBurglarEvent> get() = events.filter { it.audience == Audience.Public }.map { it.event }

fun CatResult.privateTo(seat: Seat): List<CatBurglarEvent> = events.filter { it.audience == Audience.ToPlayer(seat) }.map { it.event }

val CatResult.model: CatBurglarModel get() = state.model

val CatResult.pending: Pending? get() = state.agenda.pending
