package dev.ttaaa.precinctnoir.engine.modes.hitmansleuth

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

typealias HitState = GameState<HitListModel, HitListStep>
typealias HitResult = ApplyResult.Accepted<HitState, HitListEvent>

/** In hand-built positions seat 0 is the Hitman and seat 1 the Sleuth. */
val HITMAN = Seat(0)
val SLEUTH = Seat(1)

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

/**
 * A Hit List position, built by hand, waiting on [toMove]'s decision.
 *
 * Board notation is [BoardAscii]. Defaults describe an ordinary mid-game Hitman turn: the Hitman is 12 (the
 * middle), the Sleuth 0 with a hand of 1 and 2, the target 24 and two face-down list cards 23 and 22.
 */
fun hit(
    board: String = CITY,
    hitman: Int = 12,
    sleuth: Int? = 0,
    hand: List<Int> = listOf(1, 2),
    target: Int? = 24,
    list: List<Int> = listOf(23, 22),
    struck: List<Int> = emptyList(),
    deck: List<Int> = listOf(20, 21),
    discard: List<Int> = emptyList(),
    removed: List<Int> = emptyList(),
    turn: Int = 3,
    toMove: Seat = HITMAN,
    prompt: String = HitList.Prompts.TURN,
    kind: PendingKind = PendingKind.TURN,
    lastShift: ShiftRecord? = null,
    interrogateDeadOnBoard: Boolean = true,
    visible: Boolean = false,
): HitState = GameState(
    actionSeq = 10,
    rng = RngState(7),
    agenda = Agenda(pending = Pending(5, toMove, kind, prompt), nextDecisionId = 6),
    model = HitListModel(
        config = HitListConfig(interrogateDeadOnBoard, visible),
        hitman = HITMAN,
        board = BoardAscii.parse(board, removed),
        deck = Deck(deck.map(::SuspectId)),
        discard = discard.map(::SuspectId),
        secrets = listOf(PlayerSecret(SuspectId(hitman)), PlayerSecret(sleuth?.let(::SuspectId), hand.map(::SuspectId))),
        hitList = list.map(::SuspectId),
        target = target?.let(::SuspectId),
        struck = struck.map(::SuspectId),
        turn = turn,
        lastShift = lastShift,
    ),
)

val HitState.actor: Seat get() = checkNotNull(agenda.pending).actor

fun HitState.options(seat: Seat = actor): List<Opt> = HitList.legalActions(this, Viewer.Player(seat))

inline fun <reified O : Opt> HitState.option(action: String): O = options().filterIsInstance<O>().single { it.action == action }

fun HitState.actions(seat: Seat = actor): List<String> = options(seat).map(Opt::action)

fun HitState.attempt(choice: Choice, seat: Seat = actor, decisionId: Int = checkNotNull(agenda.pending).id) =
    HitList.apply(this, Command(seat, decisionId, choice))

/** Applies [choice] for the pending actor; it must be accepted. */
fun HitState.act(choice: Choice): HitResult {
    val result = attempt(choice)
    check(result is ApplyResult.Accepted) { "expected $choice to be accepted, got $result" }
    return result
}

fun HitState.rejection(choice: Choice, seat: Seat = actor): Rejection {
    val result = attempt(choice, seat)
    check(result is ApplyResult.Rejected) { "expected $choice to be rejected, got $result" }
    return result.reason
}

val HitResult.public: List<HitListEvent> get() = events.filter { it.audience == Audience.Public }.map { it.event }

fun HitResult.privateTo(seat: Seat): List<HitListEvent> = events.filter { it.audience == Audience.ToPlayer(seat) }.map { it.event }

val HitResult.model: HitListModel get() = state.model

val HitResult.pending: Pending? get() = state.agenda.pending
