package dev.ttaaa.precinctnoir.engine.modes.spygames

import dev.ttaaa.precinctnoir.engine.core.board.Board
import dev.ttaaa.precinctnoir.engine.core.board.CollapseDirection
import dev.ttaaa.precinctnoir.engine.core.board.Line
import dev.ttaaa.precinctnoir.engine.core.board.ShiftRecord
import dev.ttaaa.precinctnoir.engine.core.cards.Deck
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
 * Lobby switches, plus one key the server sets.
 *
 * @property teamSeed set by the server from the room code, so a room keeps its agencies from game to game.
 *   `null` deals them from the game's own randomness.
 */
@Serializable
data class SpyRingConfig(
    val teamsShareIdentities: Boolean = false,
    val sevenPlayers: Boolean = false,
    val forceFreeForAll: Boolean = false,
    val teamSeed: Long? = null,
)

/** Who plays together. In a free-for-all every spy is a side of one. */
@Serializable
data class Side(val seats: List<Seat>, val trophies: List<SuspectId> = emptyList())

/**
 * Everything about a Spy Ring game except the generic flow envelope.
 *
 * @property sides agencies (or lone spies), in the order their first members play.
 * @property order the turn order: agencies interleaved (A1 B1 C1 A2 B2 C2…), or seat order in a free-for-all.
 * @property current index into [order] of the spy whose turn it is.
 * @property identities indexed by seat. Every spy always has one.
 * @property discard cards passed over while redrawing because their suspect had died.
 * @property turn counts every spy's turns, starting at 1.
 * @property leads what each spy has learned about where the others hide (schema v2).
 */
@Serializable
data class SpyRingModel(
    val config: SpyRingConfig,
    val board: Board,
    val deck: Deck,
    val sides: List<Side>,
    val order: List<Seat>,
    val identities: List<SuspectId>,
    val trophiesToWin: Int,
    val current: Int,
    val discard: List<SuspectId> = emptyList(),
    val turn: Int = 1,
    val lastShift: ShiftRecord? = null,
    val leads: Leads = Leads(),
) {
    init {
        require(order.sorted() == seats) { "the turn order must list every seat once: $order" }
        require(sides.flatMap(Side::seats).sortedBy(Seat::index) == seats) { "every seat belongs to exactly one side: $sides" }
        require(current in order.indices) { "current turn $current is outside the order" }
    }

    val seats: List<Seat> get() = identities.indices.map(::Seat)

    /** Agencies of two or three; `false` in a free-for-all. */
    val teamPlay: Boolean get() = sides.any { it.seats.size > 1 }

    fun sideOf(seat: Seat): Int = sides.indexOfFirst { seat in it.seats }

    fun identity(seat: Seat): SuspectId = identities[seat.index]

    /** The rest of [seat]'s agency. */
    fun partners(seat: Seat): List<Seat> = sides[sideOf(seat)].seats - seat

    private fun List<Seat>.sorted(): List<Seat> = sortedBy(Seat::index)
}

@Serializable
sealed interface SpyRingStep {
    /** Announces the sides and tells every spy who they are. */
    @Serializable
    @SerialName("start")
    data object Start : SpyRingStep

    @Serializable
    @SerialName("begin_turn")
    data object BeginTurn : SpyRingStep

    @Serializable
    @SerialName("end_turn")
    data object EndTurn : SpyRingStep
}

/** Case-log events. Private ones go to one spy (or one agency); public ones never depend on hidden values. */
@Serializable
sealed interface SpyRingEvent {
    @Serializable
    @SerialName("game_started")
    data class GameStarted(val sides: List<List<Seat>>, val order: List<Seat>, val trophiesToWin: Int) : SpyRingEvent

    @Serializable
    @SerialName("turn_started")
    data class TurnStarted(val seat: Seat, val turn: Int) : SpyRingEvent

    /** Private: your (new) identity. */
    @Serializable
    @SerialName("your_identity")
    data class YourIdentity(val card: SuspectId) : SpyRingEvent

    /** To the agency only, with `teamsShareIdentities`: a partner's (new) identity. */
    @Serializable
    @SerialName("partner_identity")
    data class PartnerIdentity(val seat: Seat, val card: SuspectId) : SpyRingEvent

    @Serializable
    @SerialName("shifted")
    data class Shifted(val seat: Seat, val line: Line, val by: Int) : SpyRingEvent

    @Serializable
    @SerialName("collapsed")
    data class Collapsed(val seat: Seat, val direction: CollapseDirection, val removed: List<SuspectId>) : SpyRingEvent

    /**
     * A rival spy was [target]: it dies and becomes a trophy of [seat]'s side, which now holds [trophies].
     * [caught] immediately draws a new identity in secret; [passedOver] are dead suspects' cards drawn on the way.
     */
    @Serializable
    @SerialName("caught")
    data class Caught(
        val seat: Seat,
        val target: SuspectId,
        val caught: Seat,
        val trophies: Int,
        val passedOver: List<SuspectId> = emptyList(),
    ) : SpyRingEvent

    /** Nobody answered. Also what catching a partner looks like (`SP-2`). */
    @Serializable
    @SerialName("nobody")
    data class Nobody(val seat: Seat, val target: SuspectId) : SpyRingEvent

    /** Every spy whose identity is in `N[target]` raised a hand, in seat order; always includes [seat]. */
    @Serializable
    @SerialName("interrogated")
    data class Interrogated(val seat: Seat, val target: SuspectId, val hands: List<Seat>) : SpyRingEvent

    @Serializable
    @SerialName("game_over")
    data class GameOver(val outcome: Outcome, val reveal: SpyReveal) : SpyRingEvent

    @Serializable
    @SerialName("nudged")
    data class Nudged(val seat: Seat) : SpyRingEvent
}

@Serializable
data class SpySideView(val seats: List<Seat>, val trophies: List<SuspectId>)

/** A partner, and their identity when the agency shares identities. */
@Serializable
data class SpyPartnerView(val seat: Seat, val identity: SuspectId?)

/** The viewer's own secrets. */
@Serializable
data class SpyMeView(val seat: Seat, val side: Int, val identity: SuspectId, val partners: List<SpyPartnerView>)

/** Everything, shown once the game is over. */
@Serializable
data class SpyReveal(val identities: List<SuspectId>)

/**
 * What only an observer sees, all game long: every spy's identity by seat, the deck from the top card down, and
 * for each spy the suspects they can't yet rule out as each other spy's identity.
 */
@Serializable
data class SpyXray(val identities: List<SuspectId>, val deck: List<SuspectId>, val hunches: List<Hunch> = emptyList())

/** One viewer's projection. The deck order and RNG state are never included, except in an observer's [xray]. */
@Serializable
data class SpyRingView(
    val board: BoardView,
    val deckCount: Int,
    val discard: List<SuspectId>,
    val sides: List<SpySideView>,
    val teamPlay: Boolean,
    val order: List<Seat>,
    val trophiesToWin: Int,
    val turn: Int,
    val lastShift: ShiftRecord?,
    val teamsShareIdentities: Boolean,
    val pending: PendingView?,
    val outcome: Outcome?,
    val me: SpyMeView?,
    val reveal: SpyReveal?,
    val xray: SpyXray? = null,
)
