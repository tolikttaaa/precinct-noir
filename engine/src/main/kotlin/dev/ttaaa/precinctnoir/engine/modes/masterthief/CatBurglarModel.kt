package dev.ttaaa.precinctnoir.engine.modes.masterthief

import dev.ttaaa.precinctnoir.engine.core.board.Board
import dev.ttaaa.precinctnoir.engine.core.board.Line
import dev.ttaaa.precinctnoir.engine.core.board.ShiftRecord
import dev.ttaaa.precinctnoir.engine.core.board.TokenKind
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

/** The first game of a match: who was the Thief and how much treasure they stole. */
@Serializable
data class FirstGame(val thief: Int, val stolen: Int)

/**
 * @property chiefChoosesOfficers lobby switch for `MT-1`: the Chief draws three and picks the plainclothes officer.
 * @property matchPlay lobby switch: two games with swapped roles; whoever stole more treasure wins the match.
 * @property thiefSeat set by the server, not the lobby: `null` picks the Thief at random, and a rematch passes the
 *   previous Chief's seat so roles swap.
 * @property firstGame set by the server for the second game of a match. It decides the roles, so [thiefSeat] then
 *   isn't needed.
 */
@Serializable
data class CatBurglarConfig(
    val chiefChoosesOfficers: Boolean = false,
    val matchPlay: Boolean = false,
    val thiefSeat: Int? = null,
    val firstGame: FirstGame? = null,
)

@Serializable
enum class CatRole {
    @SerialName("thief")
    THIEF,

    @SerialName("chief")
    CHIEF,
}

/**
 * Everything about a Cat Burglar game except the generic flow envelope.
 *
 * Uniformed officers are markers on the board; the treasure is a token on each suspect.
 *
 * @property secrets indexed by seat. The Thief's identity is the active one (`null` only while they choose it) and
 *   the hand holds the other cards for disguises. The Chief's identity is the plainclothes officer (`null` only while
 *   they choose one with `chiefChoosesOfficers`, when the hand holds the three cards drawn).
 * @property firstGame the first game of the match, when this is the second; `null` otherwise.
 * @property turn counts every player's turns, starting at 1 with the Thief's first.
 * @property leads what each player has learned about where the other hides.
 */
@Serializable
data class CatBurglarModel(
    val config: CatBurglarConfig,
    val thief: Seat,
    val board: Board,
    val deck: Deck,
    val discard: List<SuspectId> = emptyList(),
    val secrets: List<PlayerSecret>,
    val firstGame: FirstGame? = null,
    val turn: Int = 1,
    val lastShift: ShiftRecord? = null,
    val leads: Leads = Leads(),
) {
    init {
        require(secrets.size == 2 && thief.index in 0..1) { "Cat Burglar has exactly two seats" }
        require(firstGame == null || firstGame.thief != thief.index) { "the second game of a match swaps roles" }
    }

    val chief: Seat get() = Seat(1 - thief.index)

    val seats: List<Seat> get() = listOf(Seat(0), Seat(1))

    val thiefIdentity: SuspectId? get() = secret(thief).identity

    val plainclothes: SuspectId? get() = secret(chief).identity

    val uniformed: List<SuspectId> get() = board.cells.filter { it.officer != null }.map { it.id }

    val stolen: Int get() = board.cells.size - board.tokenCount(TokenKind.TREASURE)

    fun roleOf(seat: Seat): CatRole = if (seat == thief) CatRole.THIEF else CatRole.CHIEF

    fun secret(seat: Seat): PlayerSecret = secrets[seat.index]
}

@Serializable
sealed interface CatBurglarStep {
    /** Posts the officers and deals the Thief's cards. */
    @Serializable
    @SerialName("start")
    data object Start : CatBurglarStep

    /** Deals the Thief's three cards and asks for the active identity. */
    @Serializable
    @SerialName("deal_thief")
    data object DealThief : CatBurglarStep

    @Serializable
    @SerialName("begin_turn")
    data class BeginTurn(val seat: Seat) : CatBurglarStep

    @Serializable
    @SerialName("end_turn")
    data class EndTurn(val seat: Seat) : CatBurglarStep
}

/** Case-log events. Private ones go to one player only; public ones never depend on hidden values. */
@Serializable
sealed interface CatBurglarEvent {
    /** [game] is 1 or 2 in a match, `null` otherwise. */
    @Serializable
    @SerialName("game_started")
    data class GameStarted(val thief: Seat, val chief: Seat, val game: Int? = null) : CatBurglarEvent

    @Serializable
    @SerialName("turn_started")
    data class TurnStarted(val seat: Seat, val turn: Int) : CatBurglarEvent

    @Serializable
    @SerialName("cards_drawn")
    data class CardsDrawn(val seat: Seat, val count: Int) : CatBurglarEvent

    /** Private: the cards you just drew. */
    @Serializable
    @SerialName("you_drew")
    data class YouDrew(val cards: List<SuspectId>) : CatBurglarEvent

    /** Private: the Thief's (new) active identity. */
    @Serializable
    @SerialName("your_identity")
    data class YourIdentity(val card: SuspectId) : CatBurglarEvent

    /** Private: the Chief's plainclothes officer. */
    @Serializable
    @SerialName("your_officer")
    data class YourOfficer(val card: SuspectId) : CatBurglarEvent

    /** The Chief's uniformed officers take their posts at the start. */
    @Serializable
    @SerialName("officers_posted")
    data class OfficersPosted(val seat: Seat, val officers: List<SuspectId>) : CatBurglarEvent

    @Serializable
    @SerialName("identity_chosen")
    data class IdentityChosen(val seat: Seat) : CatBurglarEvent

    @Serializable
    @SerialName("shifted")
    data class Shifted(val seat: Seat, val line: Line, val by: Int) : CatBurglarEvent

    /** [stolen] is the Thief's total so far. */
    @Serializable
    @SerialName("stole")
    data class Stole(val seat: Seat, val from: SuspectId, val stolen: Int) : CatBurglarEvent

    /** A quick disguise: it looks the same whichever card the Thief picked, even the same one again. */
    @Serializable
    @SerialName("disguised")
    data class Disguised(val seat: Seat) : CatBurglarEvent

    /** The Chief never says which officer made the arrest. */
    @Serializable
    @SerialName("accused")
    data class Accused(val seat: Seat, val target: SuspectId, val correct: Boolean) : CatBurglarEvent

    /** The deck's top card becomes a uniformed officer. */
    @Serializable
    @SerialName("sworn_in")
    data class SwornIn(val seat: Seat, val officer: SuspectId) : CatBurglarEvent

    @Serializable
    @SerialName("dismissed")
    data class Dismissed(val seat: Seat, val officer: SuspectId) : CatBurglarEvent

    /** The Thief's free grab after a swearing-in (`MT-3`). */
    @Serializable
    @SerialName("grabbed")
    data class Grabbed(val seat: Seat, val from: SuspectId, val stolen: Int) : CatBurglarEvent

    /**
     * [game] is how this game ended. [outcome] decides the room: the same as [game], except at the end of a match,
     * when it is the match's result. [hauls] (treasure stolen per seat, in seat order) is set in match play.
     */
    @Serializable
    @SerialName("game_over")
    data class GameOver(val outcome: Outcome, val game: Outcome, val reveal: CatReveal, val hauls: List<Int>? = null) :
        CatBurglarEvent

    @Serializable
    @SerialName("nudged")
    data class Nudged(val seat: Seat) : CatBurglarEvent
}

@Serializable
data class CatSeatView(val seat: Seat, val role: CatRole, val handCount: Int)

/** The viewer's own secrets: the Thief's active identity and hand, or the Chief's plainclothes officer. */
@Serializable
data class CatMeView(val seat: Seat, val role: CatRole, val identity: SuspectId?, val hand: List<SuspectId>)

@Serializable
data class CatSeatReveal(val seat: Seat, val role: CatRole, val identity: SuspectId?, val hand: List<SuspectId>)

@Serializable
data class CatReveal(val seats: List<CatSeatReveal>)

/** What only an observer sees, all game long: the final reveal, the deck from the top down, and the hunches. */
@Serializable
data class CatXray(val seats: List<CatSeatReveal>, val deck: List<SuspectId>, val hunches: List<Hunch> = emptyList())

/**
 * One viewer's projection. The deck order and RNG state are never included. An observer's [xray] has all of it.
 *
 * @property stolen treasure the Thief has taken so far, out of [treasureTotal].
 * @property game 1 or 2 in match play, `null` otherwise. @property firstGame the first game's result, in the second.
 */
@Serializable
data class CatBurglarView(
    val board: BoardView,
    val deckCount: Int,
    val discard: List<SuspectId>,
    val seats: List<CatSeatView>,
    val stolen: Int,
    val treasureTotal: Int,
    val turn: Int,
    val lastShift: ShiftRecord?,
    val chiefChoosesOfficers: Boolean,
    val matchPlay: Boolean,
    val game: Int?,
    val firstGame: FirstGame?,
    val pending: PendingView?,
    val outcome: Outcome?,
    val me: CatMeView?,
    val reveal: CatReveal?,
    val xray: CatXray? = null,
)
