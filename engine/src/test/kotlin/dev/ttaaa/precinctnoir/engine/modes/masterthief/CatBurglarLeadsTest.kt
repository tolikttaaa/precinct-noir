package dev.ttaaa.precinctnoir.engine.modes.masterthief

import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.legal.PickChoice
import dev.ttaaa.precinctnoir.engine.core.legal.SimpleChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetChoice
import dev.ttaaa.precinctnoir.engine.core.rules.Hunch
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglar.Actions
import dev.ttaaa.precinctnoir.engine.testing.playout
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.collections.shouldContain
import io.kotest.matchers.collections.shouldNotContain
import io.kotest.matchers.ints.shouldBeGreaterThan
import io.kotest.matchers.nulls.shouldBeNull
import io.kotest.matchers.nulls.shouldNotBeNull
import io.kotest.matchers.shouldBe
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

private val configs: List<JsonObject> = listOf(
    JsonObject(emptyMap()),
    buildJsonObject { put("chiefChoosesOfficers", JsonPrimitive(true)) },
)

/** What each player can work out about the other: never wrong, and sharpened by every answer. */
class CatBurglarLeadsTest : FunSpec({

    fun List<Hunch>.of(knower: Seat) = single { it.knower == knower }.suspects

    test("every hunch holds the truth, in thousands of random positions, with every switch") {
        var checked = 0
        var narrowed = 0
        for ((c, cfg) in configs.withIndex()) {
            for (seed in 1L..40L) {
                CatBurglar.playout(2, cfg, seed = c * 1_000L + seed, maxSteps = 400) { step ->
                    if (step.after.outcome != null) return@playout
                    val m = step.after.model
                    val hunches = CatBurglar.hunches(m)
                    hunches.forEach { hunch ->
                        hunch.suspects shouldContain m.secret(hunch.target).identity!!
                        checked++
                        if (hunch.suspects.size <= 9) narrowed++
                    }
                    hunches.size shouldBe listOf(m.thiefIdentity, m.plainclothes).count { it != null }
                }
            }
        }
        checked shouldBeGreaterThan 10_000
        narrowed shouldBeGreaterThan 100
    }

    test("a steal places the Thief in N[victim]; a disguise wipes the slate") {
        val stole = cat().act(TargetChoice(Actions.STEAL, s(18)))
        CatBurglar.hunches(stole.model).of(CHIEF) shouldBe ids(12, 13, 14, 17, 18, 19, 22, 23)
        val disguised = stole.state.act(SimpleChoice(Actions.SWEAR_IN)).state
            .act(PickChoice(Actions.DISMISS, listOf(s(20)))).state
            .act(TargetChoice(Actions.GRAB, s(4))).state
            .act(PickChoice(Actions.DISGUISE, listOf(s(6)))).model
        // Everyone but the Chief's own card, the two uniformed officers and the dismissed one.
        CatBurglar.hunches(disguised).of(CHIEF).size shouldBe 25 - 1 - 2 - 1
    }

    test("a free grab says nothing about where the Thief is") {
        val before = cat(toMove = CHIEF).act(SimpleChoice(Actions.SWEAR_IN)).state.act(PickChoice(Actions.DISMISS, listOf(s(20)))).state
        before.act(TargetChoice(Actions.GRAB, s(4))).model.leads shouldBe before.model.leads
    }

    test("a wrong accusation clears its suspect; one no uniform could make places the plainclothes officer") {
        // 1 is next to the uniformed officer on 0, so the Thief learns nothing about the plainclothes officer.
        val nearUniform = cat(toMove = CHIEF).act(TargetChoice(Actions.ACCUSE, s(1))).model
        CatBurglar.hunches(nearUniform).of(CHIEF) shouldNotContain s(1)
        CatBurglar.hunches(nearUniform).of(THIEF).size shouldBe 25 - 3 - 2
        // 8 is next to the plainclothes officer (2) only: the Thief learns the officer is in N[8].
        val farFromUniforms = cat(toMove = CHIEF).act(TargetChoice(Actions.ACCUSE, s(8))).model
        CatBurglar.hunches(farFromUniforms).of(THIEF) shouldBe ids(2, 3, 4, 7, 8, 9, 13, 14)
    }

    test("hunches leave out the knower's own cards, the discard pile and the uniformed officers") {
        val m = cat(discard = listOf(5)).model
        CatBurglar.hunches(m).of(CHIEF).let {
            it shouldNotContain s(2)
            it shouldNotContain s(5)
            it shouldNotContain s(0)
            it shouldContain s(12)
        }
        CatBurglar.hunches(m).of(THIEF).let {
            it shouldNotContain s(12)
            it shouldNotContain s(6)
            it shouldContain s(2)
        }
    }

    test("only an observer is shown the hunches, and only while the game is on; nobody is hunted before choosing") {
        val state = cat()
        CatBurglar.project(state, Viewer.Observer).xray.shouldNotBeNull().hunches.size shouldBe 2
        CatBurglar.project(cat(thief = null, hand = listOf(6, 18, 12)), Viewer.Observer).xray!!.hunches.single().target shouldBe CHIEF
        val over = cat(board = cityWithTreasureOn(12)).act(TargetChoice(Actions.STEAL, s(12))).state
        CatBurglar.project(over, Viewer.Observer).xray!!.hunches.shouldBeEmpty()
        CatBurglar.project(state, Viewer.Player(THIEF)).xray.shouldBeNull()
    }
})
