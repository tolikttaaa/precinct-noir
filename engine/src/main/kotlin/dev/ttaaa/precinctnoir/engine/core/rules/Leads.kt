package dev.ttaaa.precinctnoir.engine.core.rules

import dev.ttaaa.precinctnoir.engine.core.board.Board
import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.ids.SuspectId
import kotlinx.serialization.Serializable

/** The suspects [knower] can't yet rule out as [target]'s identity, going by what [knower] has seen and heard. */
@Serializable
data class Hunch(val knower: Seat, val target: Seat, val suspects: List<SuspectId>)

/**
 * What each player has learned from the case log about where the others hide: for a knower and a target, the
 * suspects still consistent with every clue since the target last took a new identity. A pair without an entry
 * has no clue yet.
 *
 * Clues are kept as suspects, not cells: a suspect carries its hider when the city moves, and "next to X" is
 * judged on the board as it was when the clue was given. What the knower can rule out by sight (the dead, cards
 * face up, their own cards) is applied only when reading, in [resolve].
 */
@Serializable
data class Leads(val hunches: List<Hunch> = emptyList()) {

    fun of(knower: Seat, target: Seat): List<SuspectId>? =
        hunches.firstOrNull { it.knower == knower && it.target == target }?.suspects

    /** Keeps only the suspects that pass [keep]; with no clue yet, starts from everyone on [board]. */
    fun narrow(knower: Seat, target: Seat, board: Board, keep: (SuspectId) -> Boolean): Leads {
        val narrowed = (of(knower, target) ?: board.suspects).filter(keep)
        return Leads(hunches.filterNot { it.knower == knower && it.target == target } + Hunch(knower, target, narrowed))
    }

    /** [target] is among [around] when [inside], or outside it otherwise. */
    fun near(knower: Seat, target: Seat, board: Board, around: Collection<SuspectId>, inside: Boolean): Leads {
        val area = around.toSet()
        return narrow(knower, target, board) { (it in area) == inside }
    }

    /** [target] took a new identity: every old clue about them is void. */
    fun forget(target: Seat): Leads = Leads(hunches.filterNot { it.target == target })

    /** The clues about [target], limited to [possible]: what [knower] can't rule out by sight, in board order. */
    fun resolve(knower: Seat, target: Seat, possible: List<SuspectId>): Hunch {
        val clues = of(knower, target)?.toSet()
        return Hunch(knower, target, if (clues == null) possible else possible.filter(clues::contains))
    }
}
