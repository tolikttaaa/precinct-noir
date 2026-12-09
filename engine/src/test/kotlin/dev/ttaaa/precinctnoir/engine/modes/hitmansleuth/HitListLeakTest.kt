package dev.ttaaa.precinctnoir.engine.modes.hitmansleuth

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
 * Non-interference: changing only what a viewer can't see must not change anything they're shown
 * (projection and legal menu). Positions come from random playouts, with and without `hitListVisibleToHitman`.
 */
class HitListLeakTest : FunSpec({

    /**
     * Reshuffles the hidden cards a viewer can't see together with the deck, keeping every count: the
     * [seats]' identities and hands, and the face-down list when [list] is set.
     */
    fun HitListModel.reshuffle(seats: List<Seat>, list: Boolean, rng: Rng): HitListModel {
        val pool = rng.shuffled(
            seats.flatMap { listOfNotNull(secret(it).identity) + secret(it).hand } + (if (list) hitList else emptyList()) + deck.cards,
        ).toMutableList()
        fun take(n: Int): List<SuspectId> = List(n) { pool.removeAt(0) }
        var secrets = secrets
        for (seat in seats) {
            val old = secret(seat)
            secrets = secrets.replace(seat, PlayerSecret(old.identity?.let { take(1).single() }, take(old.hand.size)))
        }
        val newList = if (list) take(hitList.size) else hitList
        return copy(secrets = secrets, hitList = newList, deck = Deck(pool))
    }

    fun positions(config: JsonObject): List<HitState> = (1L..30L).flatMap { seed ->
        val states = mutableListOf<HitState>()
        HitList.playout(2, config, seed, maxSteps = 200) { states += it.after }
        states.filter { it.outcome == null }
    }

    val plain = positions(JsonObject(emptyMap()))
    val visible = positions(buildJsonObject { put("hitListVisibleToHitman", JsonPrimitive(true)) })

    test("a player's view and menu don't depend on the opponent's secrets, the face-down list, the deck order or the RNG") {
        val rng = Rng.seeded(5)
        for (state in plain + visible) {
            val m = state.model
            for (viewer in m.seats) {
                val opponent = Seat(1 - viewer.index)
                val seesList = viewer == m.hitman && m.config.hitListVisibleToHitman
                repeat(3) {
                    val hidden = state.copy(model = m.reshuffle(listOf(opponent), list = !seesList, rng), rng = RngState(rng.nextLong()))
                    val who = Viewer.Player(viewer)
                    HitList.project(hidden, who) shouldBe HitList.project(state, who)
                    HitList.legalActions(hidden, who) shouldBe HitList.legalActions(state, who)
                }
            }
        }
    }

    test("the shared screen sees no secrets at all") {
        val rng = Rng.seeded(6)
        for (state in plain + visible) {
            val hidden = state.copy(model = state.model.reshuffle(state.model.seats, list = true, rng), rng = RngState(rng.nextLong()))
            HitList.project(hidden, Viewer.Spectator) shouldBe HitList.project(state, Viewer.Spectator)
        }
    }

    test("serialized views never contain the deck order or the RNG state, and only the Hitman with the switch sees the list") {
        for (state in (plain + visible).take(300)) {
            for (viewer in listOf(Viewer.Spectator, Viewer.Player(Seat(0)), Viewer.Player(Seat(1)))) {
                val view = HitList.project(state, viewer)
                val json = EngineJson.encodeToString(HitListView.serializer(), view)
                json shouldNotContain "\"rng\""
                json shouldNotContain "\"cards\""
                if (viewer == Viewer.Spectator) json shouldNotContain "\"me\""
                val hitman = viewer == Viewer.Player(state.model.hitman)
                (view.hitList != null) shouldBe (hitman && state.model.config.hitListVisibleToHitman)
            }
        }
    }

    test("an observer sees every secret, the face-down list and the deck order; nobody else gets an x-ray") {
        for (state in (plain + visible).take(300)) {
            val m = state.model
            val xray = HitList.project(state, Viewer.Observer).xray.shouldNotBeNull()
            xray.deck shouldBe m.deck.cards
            xray.hitList shouldBe m.hitList
            xray.seats.map { Triple(it.role, it.identity, it.hand) } shouldBe
                m.seats.map { Triple(m.roleOf(it), m.secret(it).identity, m.secret(it).hand) }
            HitList.project(state, Viewer.Observer).me.shouldBeNull()
            HitList.legalActions(state, Viewer.Observer).shouldBeEmpty()
            for (viewer in listOf(Viewer.Spectator) + m.seats.map { Viewer.Player(it) }) {
                HitList.project(state, viewer).xray.shouldBeNull()
            }
        }
    }

    test("sanity: the perturbation really changes hidden data while keeping counts") {
        val rng = Rng.seeded(7)
        val changed = plain.count { state ->
            val m = state.model
            val hidden = m.reshuffle(m.seats, list = true, rng)
            hidden.deck.size shouldBe m.deck.size
            hidden.hitList.size shouldBe m.hitList.size
            hidden.secrets.map { it.hand.size } shouldBe m.secrets.map { it.hand.size }
            hidden != m
        }
        (changed > plain.size / 2) shouldBe true
    }
})
