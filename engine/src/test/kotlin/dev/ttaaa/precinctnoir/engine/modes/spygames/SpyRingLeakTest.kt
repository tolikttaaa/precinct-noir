package dev.ttaaa.precinctnoir.engine.modes.spygames

import dev.ttaaa.precinctnoir.engine.core.cards.Deck
import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.persist.EngineJson
import dev.ttaaa.precinctnoir.engine.core.rng.Rng
import dev.ttaaa.precinctnoir.engine.core.rng.RngState
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.testing.playout
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.nulls.shouldBeNull
import io.kotest.matchers.nulls.shouldNotBeNull
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldNotContain

/**
 * Non-interference: changing only what a viewer can't see (other spies' identities, the deck order, the RNG)
 * must not change anything they're shown (projection and legal menu). Positions come from random playouts.
 */
class SpyRingLeakTest : FunSpec({

    /** Reshuffles the identities of [hidden] seats together with the deck, keeping every count the same. */
    fun SpyRingModel.reshuffle(hidden: List<Seat>, rng: Rng): SpyRingModel {
        val pool = rng.shuffled(hidden.map(::identity) + deck.cards)
        val identities = identities.toMutableList()
        hidden.forEachIndexed { i, seat -> identities[seat.index] = pool[i] }
        return copy(identities = identities, deck = Deck(pool.drop(hidden.size)))
    }

    /** Seats whose identities [viewer] may not see. */
    fun SpyRingModel.hiddenFrom(viewer: Seat): List<Seat> =
        seats - viewer - (if (config.teamsShareIdentities) partners(viewer) else emptyList()).toSet()

    val positions: List<SpyState> = listOf(
        4 to config(),
        6 to config("teamSeed" to 5L),
        9 to config("teamsShareIdentities" to true),
        8 to config("teamsShareIdentities" to true, "forceFreeForAll" to true),
    ).flatMap { (players, cfg) ->
        (1L..8L).flatMap { seed ->
            val states = mutableListOf<SpyState>()
            SpyRing.playout(players, cfg, seed, maxSteps = 120) { states += it.after }
            states.filter { it.outcome == null }
        }
    }

    test("a spy's view and menu don't depend on hidden identities, the deck order or the RNG") {
        val rng = Rng.seeded(5)
        for (state in positions) {
            val m = state.model
            for (viewer in m.seats) {
                val hidden = state.copy(model = m.reshuffle(m.hiddenFrom(viewer), rng), rng = RngState(rng.nextLong()))
                val who = Viewer.Player(viewer)
                SpyRing.project(hidden, who) shouldBe SpyRing.project(state, who)
                SpyRing.legalActions(hidden, who) shouldBe SpyRing.legalActions(state, who)
            }
        }
    }

    test("the shared screen sees no identities at all") {
        val rng = Rng.seeded(6)
        for (state in positions) {
            val hidden = state.copy(model = state.model.reshuffle(state.model.seats, rng), rng = RngState(rng.nextLong()))
            SpyRing.project(hidden, Viewer.Spectator) shouldBe SpyRing.project(state, Viewer.Spectator)
        }
    }

    test("serialized views never contain the deck order, the RNG state or the identity list") {
        for (state in positions.take(150)) {
            for (viewer in listOf(Viewer.Spectator) + state.model.seats.map { Viewer.Player(it) }) {
                val json = EngineJson.encodeToString(SpyRingView.serializer(), SpyRing.project(state, viewer))
                json shouldNotContain "\"rng\""
                json shouldNotContain "\"cards\""
                json shouldNotContain "\"identities\""
                if (viewer == Viewer.Spectator) json shouldNotContain "\"me\""
            }
        }
    }

    test("an observer sees every identity and the deck order; nobody else gets an x-ray") {
        for (state in positions.take(150)) {
            val m = state.model
            val xray = SpyRing.project(state, Viewer.Observer).xray.shouldNotBeNull()
            xray.identities shouldBe m.identities
            xray.deck shouldBe m.deck.cards
            SpyRing.project(state, Viewer.Observer).me.shouldBeNull()
            SpyRing.legalActions(state, Viewer.Observer).shouldBeEmpty()
            for (viewer in listOf(Viewer.Spectator) + m.seats.map { Viewer.Player(it) }) {
                SpyRing.project(state, viewer).xray.shouldBeNull()
            }
        }
    }

    test("sanity: the perturbation really changes hidden identities while keeping counts") {
        val rng = Rng.seeded(7)
        val changed = positions.count { state ->
            val m = state.model
            val hidden = m.reshuffle(m.seats.drop(1), rng)
            hidden.deck.size shouldBe m.deck.size
            (hidden.identities + hidden.deck.cards).toSet() shouldBe (m.identities + m.deck.cards).toSet()
            hidden.identity(Seat(0)) shouldBe m.identity(Seat(0))
            hidden != m
        }
        (changed > positions.size / 2) shouldBe true
    }
})
