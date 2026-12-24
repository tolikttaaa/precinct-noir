package dev.ttaaa.precinctnoir.engine.modes.hitmansleuth

import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.legal.PickChoice
import dev.ttaaa.precinctnoir.engine.core.legal.SimpleChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetChoice
import dev.ttaaa.precinctnoir.engine.core.rules.Hunch
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitList.Actions
import dev.ttaaa.precinctnoir.engine.testing.playout
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.collections.shouldContain
import io.kotest.matchers.collections.shouldContainAll
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.collections.shouldHaveSize
import io.kotest.matchers.collections.shouldNotContain
import io.kotest.matchers.ints.shouldBeGreaterThan
import io.kotest.matchers.nulls.shouldBeNull
import io.kotest.matchers.nulls.shouldNotBeNull
import io.kotest.matchers.shouldBe
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

/** Every lobby switch, on and off. */
private val configs: List<JsonObject> = listOf(
    JsonObject(emptyMap()),
    buildJsonObject { put("hitListVisibleToHitman", JsonPrimitive(true)) },
    buildJsonObject { put("interrogateDeadOnBoard", JsonPrimitive(false)) },
    buildJsonObject {
        put("hitListVisibleToHitman", JsonPrimitive(true))
        put("interrogateDeadOnBoard", JsonPrimitive(false))
    },
)

/** What each player can work out about the other's identity: never wrong, and sharpened by every answer. */
class HitListLeadsTest : FunSpec({

    fun Hunch.truth(m: HitListModel) = m.secret(target).identity

    fun Hunch.about(knower: Seat) = this.knower == knower

    test("every hunch holds the truth, in thousands of random positions, with every switch") {
        var narrowed = 0
        var checked = 0
        for ((c, cfg) in configs.withIndex()) {
            for (seed in 1L..40L) {
                HitList.playout(2, cfg, seed = c * 1_000L + seed, maxSteps = 400) { step ->
                    if (step.after.outcome != null) return@playout
                    val m = step.after.model
                    val hunches = HitList.hunches(m)
                    hunches.forEach { hunch ->
                        hunch.suspects shouldContain hunch.truth(m)!!
                        hunch.knower.index shouldBe 1 - hunch.target.index
                        checked++
                    }
                    // The Sleuth is hunted only while they hold an identity; the Hitman always.
                    hunches.size shouldBe if (m.sleuthIdentity == null) 1 else 2
                    val sleuthView = hunches.first { it.knower == m.sleuth }
                    if (sleuthView.suspects.size < m.board.living().size - 6) narrowed++
                }
            }
        }
        checked shouldBeGreaterThan 5_000
        narrowed shouldBeGreaterThan 1_000
    }

    test("each public answer narrows the hunch it is about") {
        for ((c, cfg) in configs.withIndex()) {
            for (seed in 1L..20L) {
                HitList.playout(2, cfg, seed = c * 5_000L + seed, maxSteps = 400) { step ->
                    if (step.after.outcome != null) return@playout
                    val m = step.after.model
                    val hunches = HitList.hunches(m)
                    val aboutHitman = hunches.single { it.target == m.hitman }.suspects
                    val aboutSleuth = hunches.singleOrNull { it.target == m.sleuth }?.suspects
                    step.events.map { it.event }.forEach { event ->
                        when (event) {
                            // The Hitman is next to their victim.
                            is HitListEvent.Killed -> m.board.neighbors(event.victim).shouldContainAll(aboutHitman)
                            // A wrong Expose clears the suspect and places the Sleuth in N[target].
                            is HitListEvent.Exposed -> {
                                aboutHitman shouldNotContain event.target
                                m.board.closedNeighbors(event.target).shouldContainAll(aboutSleuth.shouldNotBeNull())
                            }
                            is HitListEvent.Exonerated -> event.hitmanAdjacent?.let { adjacent ->
                                val near = m.board.neighbors(event.card)
                                aboutHitman.forEach { (it in near) shouldBe adjacent }
                            }
                            else -> Unit
                        }
                    }
                }
            }
        }
    }

    test("a successful escape wipes the slate on the Hitman; a failed one changes nothing") {
        var wiped = 0
        var failed = 0
        for (seed in 1L..80L) {
            HitList.playout(2, JsonObject(emptyMap()), seed = seed, maxSteps = 400) { step ->
                val escape = step.events.map { it.event }.filterIsInstance<HitListEvent.Escaped>().singleOrNull() ?: return@playout
                val before = step.before.model.leads.of(step.before.model.sleuth, step.before.model.hitman)
                val after = step.after.model.leads.of(step.after.model.sleuth, step.after.model.hitman)
                if (escape.exonerated != null) {
                    after.shouldBeNull()
                    wiped++
                } else {
                    after shouldBe before
                    failed++
                }
            }
        }
        wiped shouldBeGreaterThan 0
        failed shouldBeGreaterThan 0
    }

    test("a Sleuth whose identity is killed is forgotten, and hunted afresh once they pick a new one") {
        val hitSleuth = hit(hitman = 6, sleuth = 0, hand = listOf(1, 2)).act(TargetChoice(Actions.KILL, s(0)))
        hitSleuth.model.leads.of(HITMAN, SLEUTH).shouldBeNull()
        HitList.hunches(hitSleuth.model).single().target shouldBe HITMAN
        val picked = hitSleuth.state.act(PickChoice(Actions.CHOOSE_IDENTITY, listOf(s(1))))
        picked.model.leads.of(HITMAN, SLEUTH).shouldBeNull()
        // The Hitman rules out only what they can see: their own card, the discard, the target.
        HitList.hunches(picked.model).single { it.target == SLEUTH }.suspects shouldBe
            picked.model.board.living() - ids(6, 24).toSet()
    }

    test("a kill places the Hitman next to the victim; a wrong Expose places the Sleuth") {
        val killed = hit(hitman = 12, sleuth = 0).act(TargetChoice(Actions.KILL, s(13)))
        HitList.hunches(killed.model).single { it.about(SLEUTH) }.suspects shouldContainExactly ids(7, 8, 9, 12, 14, 17, 18, 19)
        val exposed = hit(hitman = 12, sleuth = 6, toMove = SLEUTH).act(TargetChoice(Actions.EXPOSE, s(0)))
        val hunches = HitList.hunches(exposed.model)
        // Exposing yourself is a legal bluff, so the Sleuth may be 0 as far as the Hitman can tell.
        hunches.single { it.about(HITMAN) }.suspects shouldContainExactly ids(0, 1, 5, 6)
        hunches.single { it.about(SLEUTH) }.suspects shouldNotContain s(0)
    }

    test("an Exonerate answer places the Hitman inside or outside the card's neighbours") {
        val placed = hit(hitman = 12, sleuth = 0, hand = listOf(6, 2), toMove = SLEUTH, deck = emptyList())
            .act(SimpleChoice(Actions.EXONERATE)).state
            .act(PickChoice(Actions.EXONERATE_PLACE, listOf(s(6))))
        placed.public.first() shouldBe HitListEvent.Exonerated(SLEUTH, s(6), placed = true, hitmanAdjacent = true)
        HitList.hunches(placed.model).single { it.about(SLEUTH) }.suspects shouldContainExactly ids(1, 5, 7, 10, 11, 12)
    }

    test("only a Hitman allowed to see the face-down list rules it out") {
        HitList.hunches(hit(visible = true).model).single { it.about(HITMAN) }.suspects shouldNotContain s(23)
        HitList.hunches(hit(visible = false).model).single { it.about(HITMAN) }.suspects shouldContain s(23)
    }

    test("only an observer is shown the hunches, and only while the game is on") {
        val game = HitList.playout(2, JsonObject(emptyMap()), seed = 7, maxSteps = 30).final
        HitList.project(game, Viewer.Observer).xray.shouldNotBeNull().hunches shouldHaveSize 2
        HitList.project(game, Viewer.Spectator).xray shouldBe null
        game.model.seats.forEach { HitList.project(game, Viewer.Player(it)).xray shouldBe null }
        val over = hit(hitman = 12, sleuth = 6, toMove = SLEUTH).act(TargetChoice(Actions.EXPOSE, s(12))).state
        over.outcome.shouldNotBeNull()
        HitList.project(over, Viewer.Observer).xray.shouldNotBeNull().hunches.shouldBeEmpty()
    }

    test("before the Sleuth chooses, only the Hitman is hunted") {
        val m = HitList.setup(2, JsonObject(emptyMap()), seed = 3).state.model
        val hunch = HitList.hunches(m).single()
        hunch.target shouldBe m.hitman
        hunch.suspects shouldBe m.board.suspects - (m.secret(m.sleuth).hand + listOfNotNull(m.target)).toSet()
    }
})
