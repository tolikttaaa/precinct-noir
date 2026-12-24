package dev.ttaaa.precinctnoir.engine.modes.hitmansleuth

import dev.ttaaa.precinctnoir.engine.core.board.Board
import dev.ttaaa.precinctnoir.engine.core.board.CollapseDirection
import dev.ttaaa.precinctnoir.engine.core.board.Line
import dev.ttaaa.precinctnoir.engine.core.board.ShiftRecord
import dev.ttaaa.precinctnoir.engine.core.cards.Deck
import dev.ttaaa.precinctnoir.engine.core.cards.PlayerSecret
import dev.ttaaa.precinctnoir.engine.core.flow.Outcome
import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.ids.SuspectId
import dev.ttaaa.precinctnoir.engine.core.rules.Hunch
import dev.ttaaa.precinctnoir.engine.core.rules.Leads
import dev.ttaaa.precinctnoir.engine.core.view.BoardView
import dev.ttaaa.precinctnoir.engine.core.view.PendingView
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/**
 * @property interrogateDeadOnBoard lobby switch for `KI-2` / `HS-7` (on by default).
 * @property hitListVisibleToHitman lobby switch for `HS-1`: the Hitman sees the face-down list and picks
 *   which card a wrong Expose sends back.
 * @property hitmanSeat set by the server, not the lobby: `null` picks the Hitman at random, and a rematch
 *   passes the previous Sleuth's seat so roles swap.
 */
@Serializable
data class HitListConfig(
    val interrogateDeadOnBoard: Boolean = true,
    val hitListVisibleToHitman: Boolean = false,
    val hitmanSeat: Int? = null,
)

@Serializable
enum class HitListRole {
    @SerialName("hitman")
    HITMAN,

    @SerialName("sleuth")
    SLEUTH,
}

/**
 * Everything about a Hit List game except the generic flow envelope.
 *
 * @property secrets indexed by seat: the Hitman holds an identity only, the Sleuth an identity (`null` only
 *   while they choose one) and a hand.
 * @property hitList the face-down list cards still to come, in order: the next target is the first.
 * @property target the current, face-up target; `null` once the list has run out.
 * @property struck crossed-off list cards, in order: targets killed and dead suspects skipped (`HS-2`).
 * @property outOfPlay exoneration cards whose suspect was removed by a collapse (`KI-8`).
 * @property turn counts every player's turns, starting at 1 with the Hitman's first.
 * @property leads what each player has learned about where the other hides (schema v2).
 */
@Serializable
data class HitListModel(
    val config: HitListConfig,
    val hitman: Seat,
    val board: Board,
    val deck: Deck,
    val discard: List<SuspectId> = emptyList(),
    val outOfPlay: List<SuspectId> = emptyList(),
    val secrets: List<PlayerSecret>,
    val hitList: List<SuspectId>,
    val target: SuspectId? = null,
    val struck: List<SuspectId> = emptyList(),
    val turn: Int = 1,
    val lastShift: ShiftRecord? = null,
    val leads: Leads = Leads(),
) {
    init {
        require(secrets.size == 2 && hitman.index in 0..1) { "The Hit List has exactly two seats" }
    }

    val sleuth: Seat get() = Seat(1 - hitman.index)

    val seats: List<Seat> get() = listOf(Seat(0), Seat(1))

    val hitmanIdentity: SuspectId get() = checkNotNull(secret(hitman).identity) { "the Hitman always has an identity" }

    val sleuthIdentity: SuspectId? get() = secret(sleuth).identity

    fun roleOf(seat: Seat): HitListRole = if (seat == hitman) HitListRole.HITMAN else HitListRole.SLEUTH

    fun secret(seat: Seat): PlayerSecret = secrets[seat.index]
}

@Serializable
sealed interface HitListStep {
    /** Deals, reveals the first target and asks the Sleuth for an identity. */
    @Serializable
    @SerialName("start")
    data object Start : HitListStep

    @Serializable
    @SerialName("begin_turn")
    data class BeginTurn(val seat: Seat) : HitListStep

    @Serializable
    @SerialName("end_turn")
    data class EndTurn(val seat: Seat) : HitListStep
}

/** Case-log events. Private ones go to one player only; public ones never depend on hidden values. */
@Serializable
sealed interface HitListEvent {
    @Serializable
    @SerialName("game_started")
    data class GameStarted(val hitman: Seat, val sleuth: Seat, val listSize: Int) : HitListEvent

    /** A new face-up target, after crossing off the dead suspects in [skipped]; `null` when the list ran out. */
    @Serializable
    @SerialName("target_revealed")
    data class TargetRevealed(val target: SuspectId?, val skipped: List<SuspectId>, val left: Int) : HitListEvent

    @Serializable
    @SerialName("turn_started")
    data class TurnStarted(val seat: Seat, val turn: Int) : HitListEvent

    /** Private: your (new) identity. */
    @Serializable
    @SerialName("your_identity")
    data class YourIdentity(val card: SuspectId) : HitListEvent

    @Serializable
    @SerialName("cards_drawn")
    data class CardsDrawn(val seat: Seat, val count: Int) : HitListEvent

    /** Private: the cards you just drew. */
    @Serializable
    @SerialName("you_drew")
    data class YouDrew(val cards: List<SuspectId>) : HitListEvent

    @Serializable
    @SerialName("identity_chosen")
    data class IdentityChosen(val seat: Seat) : HitListEvent

    @Serializable
    @SerialName("shifted")
    data class Shifted(val seat: Seat, val line: Line, val by: Int) : HitListEvent

    @Serializable
    @SerialName("collapsed")
    data class Collapsed(val seat: Seat, val direction: CollapseDirection, val removed: List<SuspectId>) : HitListEvent

    /**
     * [fromHand]: the victim's card was in the Sleuth's hand and is now discarded. [wasTarget]: the victim was
     * the current target. [sleuthHit]: the victim was the Sleuth's identity (announced, owner's choice).
     */
    @Serializable
    @SerialName("killed")
    data class Killed(
        val seat: Seat,
        val victim: SuspectId,
        val fromHand: Boolean,
        val wasTarget: Boolean,
        val sleuthHit: Boolean,
    ) : HitListEvent

    /** Success shows the Hitman's old identity as [exonerated] and adds a list card; failure shows the [discarded] card. */
    @Serializable
    @SerialName("escaped")
    data class Escaped(val seat: Seat, val exonerated: SuspectId? = null, val discarded: SuspectId? = null) : HitListEvent

    @Serializable
    @SerialName("exposed")
    data class Exposed(val seat: Seat, val target: SuspectId, val correct: Boolean) : HitListEvent

    /** A face-down list card went to the bottom of the deck after a wrong Expose; [left] are still face-down. */
    @Serializable
    @SerialName("list_card_returned")
    data class ListCardReturned(val left: Int) : HitListEvent

    /** [hitmanAdjacent] is `null` when nobody is asked (the suspect left the board, or `KI-2` is off). */
    @Serializable
    @SerialName("exonerated")
    data class Exonerated(val seat: Seat, val card: SuspectId, val placed: Boolean, val hitmanAdjacent: Boolean? = null) :
        HitListEvent

    @Serializable
    @SerialName("game_over")
    data class GameOver(val outcome: Outcome, val reveal: HitReveal) : HitListEvent

    @Serializable
    @SerialName("nudged")
    data class Nudged(val seat: Seat) : HitListEvent
}

@Serializable
data class HitSeatView(val seat: Seat, val role: HitListRole, val handCount: Int)

/** The viewer's own secrets. */
@Serializable
data class HitMeView(val seat: Seat, val role: HitListRole, val identity: SuspectId?, val hand: List<SuspectId>)

@Serializable
data class HitSeatReveal(val seat: Seat, val role: HitListRole, val identity: SuspectId?, val hand: List<SuspectId>)

/** Everything, shown once the game is over, including the face-down list cards left. */
@Serializable
data class HitReveal(val seats: List<HitSeatReveal>, val hitList: List<SuspectId>)

/**
 * What only an observer sees, all game long: the same as the final reveal, plus the deck from the top card down
 * and, for each player, the suspects they can't yet rule out as the other's identity.
 */
@Serializable
data class HitXray(
    val seats: List<HitSeatReveal>,
    val hitList: List<SuspectId>,
    val deck: List<SuspectId>,
    val hunches: List<Hunch> = emptyList(),
)

/**
 * One viewer's projection. The deck order and RNG state are never included, and the face-down list only
 * for the Hitman with `hitListVisibleToHitman`. An observer's [xray] has all of it.
 *
 * @property listCount face-down list cards still to come.
 */
@Serializable
data class HitListView(
    val board: BoardView,
    val deckCount: Int,
    val discard: List<SuspectId>,
    val outOfPlay: List<SuspectId>,
    val seats: List<HitSeatView>,
    val target: SuspectId?,
    val listCount: Int,
    val struck: List<SuspectId>,
    val hitList: List<SuspectId>?,
    val turn: Int,
    val lastShift: ShiftRecord?,
    val interrogateDeadOnBoard: Boolean,
    val hitListVisibleToHitman: Boolean,
    val pending: PendingView?,
    val outcome: Outcome?,
    val me: HitMeView?,
    val reveal: HitReveal?,
    val xray: HitXray? = null,
)
