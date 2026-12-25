package dev.ttaaa.precinctnoir.engine.modes.masterthief

import dev.ttaaa.precinctnoir.engine.core.cards.Deck
import dev.ttaaa.precinctnoir.engine.core.cards.PlayerSecret
import dev.ttaaa.precinctnoir.engine.core.cards.replace
import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.ids.SuspectId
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
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

/**
 * Non-interference: changing only what a viewer can't see must not change anything they're shown (projection and
 * legal menu). Positions come from random playouts, with and without `chiefChoosesOfficers`.
 */
class CatBurglarLeakTest : FunSpec({

    /** Reshuffles the [seats]' identities and hands together with the deck, keeping every count. */
    fun CatBurglarModel.reshuffle(seats: List<Seat>, rng: Rng): CatBurglarModel {
        val pool = rng.shuffled(seats.flatMap { listOfNotNull(secret(it).identity) + secret(it).hand } + deck.cards).toMutableList()
        fun take(n: Int): List<SuspectId> = List(n) { pool.removeAt(0) }
        var secrets = secrets
        for (seat in seats) {
            val old = secret(seat)
            secrets = secrets.replace(seat, PlayerSecret(old.identity?.let { take(1).single() }, take(old.hand.size)))
        }
        return copy(secrets = secrets, deck = Deck(pool))
    }

    fun positions(config: JsonObject): List<CatState> = (1L..30L).flatMap { seed ->
        val states = mutableListOf<CatState>()
        CatBurglar.playout(2, config, seed, maxSteps = 200) { states += it.after }
        states.filter { it.outcome == null }
    }

    val plain = positions(JsonObject(emptyMap()))
    val choosing = positions(buildJsonObject { put("chiefChoosesOfficers", JsonPrimitive(true)) })

    test("a player's view and menu don't depend on the opponent's secrets, the deck order or the RNG") {
        val rng = Rng.seeded(5)
        for (state in plain + choosing) {
            val m = state.model
            for (viewer in m.seats) {
                val opponent = Seat(1 - viewer.index)
                repeat(3) {
                    val hidden = state.copy(model = m.reshuffle(listOf(opponent), rng), rng = RngState(rng.nextLong()))
                    val who = Viewer.Player(viewer)
                    CatBurglar.project(hidden, who) shouldBe CatBurglar.project(state, who)
                    CatBurglar.legalActions(hidden, who) shouldBe CatBurglar.legalActions(state, who)
                }
            }
        }
    }

    test("the shared screen sees no secrets at all") {
        val rng = Rng.seeded(6)
        for (state in plain + choosing) {
            val hidden = state.copy(model = state.model.reshuffle(state.model.seats, rng), rng = RngState(rng.nextLong()))
            CatBurglar.project(hidden, Viewer.Spectator) shouldBe CatBurglar.project(state, Viewer.Spectator)
        }
    }

    test("serialized views never contain the deck order or the RNG state") {
        for (state in (plain + choosing).take(300)) {
            for (viewer in listOf(Viewer.Spectator, Viewer.Player(Seat(0)), Viewer.Player(Seat(1)))) {
                val json = EngineJson.encodeToString(CatBurglarView.serializer(), CatBurglar.project(state, viewer))
                json shouldNotContain "\"rng\""
                json shouldNotContain "\"deck\":"
                if (viewer == Viewer.Spectator) json shouldNotContain "\"me\""
            }
        }
    }

    test("an observer sees every secret and the deck order; nobody else gets an x-ray") {
        for (state in (plain + choosing).take(300)) {
            val m = state.model
            val view = CatBurglar.project(state, Viewer.Observer)
            val xray = view.xray.shouldNotBeNull()
            xray.deck shouldBe m.deck.cards
            xray.seats.map { Triple(it.role, it.identity, it.hand) } shouldBe
                m.seats.map { Triple(m.roleOf(it), m.secret(it).identity, m.secret(it).hand) }
            view.me.shouldBeNull()
            CatBurglar.legalActions(state, Viewer.Observer).shouldBeEmpty()
            for (viewer in listOf(Viewer.Spectator) + m.seats.map { Viewer.Player(it) }) {
                CatBurglar.project(state, viewer).xray.shouldBeNull()
            }
        }
    }

    test("sanity: the perturbation really changes hidden data while keeping counts") {
        val rng = Rng.seeded(7)
        val changed = plain.count { state ->
            val m = state.model
            val hidden = m.reshuffle(m.seats, rng)
            hidden.deck.size shouldBe m.deck.size
            hidden.secrets.map { it.hand.size } shouldBe m.secrets.map { it.hand.size }
            hidden.secrets != m.secrets
        }
        (changed > plain.size / 2) shouldBe true
    }
})
