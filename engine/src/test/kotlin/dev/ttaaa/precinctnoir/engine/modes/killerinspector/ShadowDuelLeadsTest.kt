package dev.ttaaa.precinctnoir.engine.modes.killerinspector

import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.rules.Hunch
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.testing.playout
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldContain
import io.kotest.matchers.collections.shouldContainAll
import io.kotest.matchers.collections.shouldHaveSize
import io.kotest.matchers.collections.shouldNotContain
import io.kotest.matchers.ints.shouldBeGreaterThan
import io.kotest.matchers.nulls.shouldNotBeNull
import io.kotest.matchers.shouldBe
import kotlinx.serialization.json.JsonObject

/** What each player can work out about the other's identity: never wrong, and sharpened by every answer. */
class ShadowDuelLeadsTest : FunSpec({

    fun Hunch.of(m: ShadowDuelModel) = m.secret(target).identity

    test("every hunch holds the truth, in thousands of random positions") {
        var narrowed = 0
        var checked = 0
        for (seed in 1L..80L) {
            ShadowDuel.playout(2, JsonObject(emptyMap()), seed = seed, maxSteps = 400) { step ->
                val m = step.after.model
                // Once the game is over everything is revealed, and the Inspector may be dead.
                if (step.after.outcome != null) return@playout
                val hunches = ShadowDuel.hunches(m)
                hunches.forEach { hunch ->
                    hunch.suspects shouldContain hunch.of(m)!!
                    hunch.knower shouldBe Seat(1 - hunch.target.index)
                    checked++
                }
                // Nobody can hunt the Inspector until they choose who to be.
                hunches.size shouldBe if (m.inspectorIdentity == null) 1 else 2
                val inspectorView = hunches.firstOrNull { it.knower == m.inspector }
                if (inspectorView != null && inspectorView.suspects.size < m.board.living().size - 4) narrowed++
            }
        }
        checked shouldBeGreaterThan 5_000
        narrowed shouldBeGreaterThan 1_000
    }

    test("each public answer narrows the hunch it is about") {
        for (seed in 1L..30L) {
            ShadowDuel.playout(2, JsonObject(emptyMap()), seed = seed, maxSteps = 400) { step ->
                val m = step.after.model
                val hunches = ShadowDuel.hunches(m)
                val aboutKiller = hunches.firstOrNull { it.target == m.killer }?.suspects
                val aboutInspector = hunches.firstOrNull { it.target == m.inspector }?.suspects
                step.events.map { it.event }.forEach { event ->
                    when (event) {
                        // The Killer is next to their victim.
                        is ShadowDuelEvent.Killed -> if (aboutKiller != null && step.after.outcome == null) {
                            m.board.neighbors(event.victim).shouldContainAll(aboutKiller)
                        }
                        // A wrong accusation clears the suspect and places the Inspector in N[target].
                        is ShadowDuelEvent.Accused -> if (!event.correct) {
                            aboutKiller.shouldNotBeNull() shouldNotContain event.target
                            m.board.closedNeighbors(event.target).shouldContainAll(aboutInspector.shouldNotBeNull())
                        }
                        is ShadowDuelEvent.Exonerated -> event.killerAdjacent?.let { adjacent ->
                            val near = m.board.neighbors(event.card)
                            aboutKiller.shouldNotBeNull().forEach { (it in near) shouldBe adjacent }
                        }
                        else -> Unit
                    }
                }
            }
        }
    }

    test("a disguise wipes the slate; a failed one changes nothing") {
        var wiped = 0
        for (seed in 1L..60L) {
            ShadowDuel.playout(2, JsonObject(emptyMap()), seed = seed, maxSteps = 400) { step ->
                val disguise = step.events.map { it.event }.filterIsInstance<ShadowDuelEvent.Disguised>().singleOrNull()
                    ?: return@playout
                val before = step.before.model.leads.of(step.before.model.inspector, step.before.model.killer)
                val after = step.after.model.leads.of(step.after.model.inspector, step.after.model.killer)
                if (disguise.exonerated != null) {
                    after shouldBe null
                    wiped++
                } else {
                    after shouldBe before
                }
            }
        }
        wiped shouldBeGreaterThan 0
    }

    test("only an observer is shown the hunches") {
        val game = ShadowDuel.playout(2, JsonObject(emptyMap()), seed = 7, maxSteps = 30).final
        ShadowDuel.project(game, Viewer.Observer).xray.shouldNotBeNull().hunches shouldHaveSize 2
        ShadowDuel.project(game, Viewer.Spectator).xray shouldBe null
        ShadowDuel.project(game, Viewer.Player(Seat(0))).xray shouldBe null
        ShadowDuel.project(game, Viewer.Player(Seat(1))).xray shouldBe null
    }

    test("before the Inspector chooses, only the Killer is hunted, and could be anyone the Inspector hasn't seen") {
        val m = ShadowDuel.setup(2, JsonObject(emptyMap()), seed = 3).state.model
        val hunch = ShadowDuel.hunches(m).single()
        hunch.target shouldBe m.killer
        hunch.suspects shouldBe m.board.suspects
    }
})
