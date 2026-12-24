package dev.ttaaa.precinctnoir.engine.modes.spygames

import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.legal.TargetChoice
import dev.ttaaa.precinctnoir.engine.core.rules.Hunch
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.testing.playout
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.collections.shouldContain
import io.kotest.matchers.collections.shouldContainAll
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.collections.shouldHaveSize
import io.kotest.matchers.collections.shouldNotContain
import io.kotest.matchers.ints.shouldBeGreaterThan
import io.kotest.matchers.nulls.shouldNotBeNull
import io.kotest.matchers.shouldBe
import kotlinx.serialization.json.JsonObject

/** Table sizes and every variant switch. */
private val tables: List<Pair<Int, JsonObject>> = listOf(
    3 to config(), 4 to config(), 5 to config(), 6 to config("teamSeed" to 3L), 8 to config(),
    9 to config(), 9 to config("teamsShareIdentities" to true), 6 to config("teamsShareIdentities" to true),
    7 to config("sevenPlayers" to true), 6 to config("forceFreeForAll" to true),
    8 to config("forceFreeForAll" to true, "teamsShareIdentities" to true),
)

/** What each spy can work out about every other spy's identity: never wrong, and sharpened by every answer. */
class SpyRingLeadsTest : FunSpec({

    fun Hunch.truth(m: SpyRingModel) = m.identity(target)

    fun Hunch.about(knower: Int, target: Int) = this.knower == Seat(knower) && this.target == Seat(target)

    test("every hunch holds the truth, in thousands of random positions, at every table size and variant") {
        var narrowed = 0
        var checked = 0
        for ((t, table) in tables.withIndex()) {
            val (players, cfg) = table
            for (game in 0L..<6L) {
                SpyRing.playout(players, cfg, seed = t * 1_000L + game, maxSteps = 300) { step ->
                    if (step.after.outcome != null) return@playout
                    val m = step.after.model
                    val hunches = SpyRing.hunches(m)
                    // Every ordered pair of distinct spies, partners included.
                    hunches.map { it.knower to it.target }.toSet().size shouldBe players * (players - 1)
                    hunches.forEach { hunch ->
                        hunch.suspects shouldContain hunch.truth(m)
                        checked++
                        if (hunch.suspects.size <= m.board.living().size / 3) narrowed++
                    }
                }
            }
        }
        checked shouldBeGreaterThan 50_000
        narrowed shouldBeGreaterThan 5_000
    }

    test("each public answer narrows the hunches it is about") {
        for ((t, table) in tables.withIndex()) {
            val (players, cfg) = table
            for (game in 0L..<3L) {
                SpyRing.playout(players, cfg, seed = t * 7_000L + game, maxSteps = 300) { step ->
                    if (step.after.outcome != null) return@playout
                    val m = step.after.model
                    val hunches = SpyRing.hunches(m)
                    val shared = m.config.teamsShareIdentities
                    step.events.map { it.event }.forEach { event ->
                        when (event) {
                            // The catcher is next to the suspect.
                            is SpyRingEvent.Caught ->
                                hunches.filter { it.target == event.seat }.forEach { m.board.neighbors(event.target).shouldContainAll(it.suspects) }
                            // ... and "nobody" also clears the suspect of every rival of the catcher.
                            is SpyRingEvent.Nobody -> hunches.forEach { hunch ->
                                if (hunch.target == event.seat) m.board.neighbors(event.target).shouldContainAll(hunch.suspects)
                                if (m.sideOf(hunch.target) != m.sideOf(event.seat)) hunch.suspects shouldNotContain event.target
                            }
                            // Everyone listed is in N[T], everyone else outside it.
                            is SpyRingEvent.Interrogated -> {
                                val around = m.board.closedNeighbors(event.target)
                                hunches.forEach { hunch ->
                                    hunch.suspects.forEach { (it in around) shouldBe (hunch.target in event.hands) }
                                }
                            }
                            else -> Unit
                        }
                    }
                    // A partner whose identity is shared is known exactly.
                    if (shared) {
                        hunches.filter { m.sideOf(it.knower) == m.sideOf(it.target) }.forEach { it.suspects shouldBe listOf(it.truth(m)) }
                    }
                }
            }
        }
    }

    test("a caught spy starts afresh; nobody else's slate is wiped") {
        var wiped = 0
        for (seed in 1L..40L) {
            SpyRing.playout(4, config(), seed = seed, maxSteps = 300) { step ->
                val caught = step.events.map { it.event }.filterIsInstance<SpyRingEvent.Caught>().singleOrNull() ?: return@playout
                step.after.model.leads.hunches.filter { it.target == caught.caught }.shouldBeEmpty()
                wiped++
            }
        }
        wiped shouldBeGreaterThan 0
    }

    test("a catch places the catcher next to the suspect, for every spy listening") {
        // Seat 0 at 12 catches 13, where seat 1 hides.
        val after = spies(identities = listOf(12, 13, 0), deck = listOf(5)).act(TargetChoice(SpyRing.Actions.CATCH, s(13)))
        val hunches = SpyRing.hunches(after.model)
        hunches.single { it.about(1, 0) }.suspects shouldContainExactly ids(7, 8, 9, 12, 14, 17, 18, 19)
        hunches.single { it.about(2, 0) }.suspects shouldContainExactly ids(7, 8, 9, 12, 14, 17, 18, 19)
        // Seat 1 took a new identity: they could be anyone alive but the spy's own card.
        hunches.single { it.about(0, 1) }.suspects shouldBe after.model.board.living() - s(12)
    }

    test("\"nobody\" clears a suspect of the catcher's rivals but not of a partner (SP-2)") {
        // Agencies {0, 2} and {1, 3}; seat 0 at 12 tries 13, where partner 2 hides.
        val after = spies(identities = listOf(12, 0, 13, 24), sides = listOf(listOf(0, 2), listOf(1, 3)))
            .act(TargetChoice(SpyRing.Actions.CATCH, s(13)))
        after.public.first() shouldBe SpyRingEvent.Nobody(Seat(0), s(13))
        val hunches = SpyRing.hunches(after.model)
        hunches.single { it.about(1, 3) }.suspects shouldNotContain s(13)
        hunches.single { it.about(0, 1) }.suspects shouldNotContain s(13)
        hunches.single { it.about(1, 2) }.suspects shouldContain s(13)
        hunches.single { it.about(3, 2) }.suspects shouldContain s(13)
    }

    test("an interrogation places the listed inside N[T] and the rest outside") {
        val after = spies(identities = listOf(12, 6, 24)).act(TargetChoice(SpyRing.Actions.INTERROGATE, s(12)))
        after.public.first() shouldBe SpyRingEvent.Interrogated(Seat(0), s(12), seats(0, 1))
        val hunches = SpyRing.hunches(after.model)
        hunches.single { it.about(2, 1) }.suspects shouldContainExactly ids(6, 7, 8, 11, 12, 13, 16, 17, 18)
        hunches.single { it.about(0, 1) }.suspects shouldContainExactly ids(6, 7, 8, 11, 13, 16, 17, 18)
        hunches.single { it.about(1, 2) }.suspects shouldBe after.model.board.suspects - ids(6, 7, 8, 11, 12, 13, 16, 17, 18).toSet()
    }

    test("only an observer is shown the hunches, and only while the game is on") {
        val game = SpyRing.playout(4, config(), seed = 7, maxSteps = 30).final
        SpyRing.project(game, Viewer.Observer).xray.shouldNotBeNull().hunches shouldHaveSize 12
        SpyRing.project(game, Viewer.Spectator).xray shouldBe null
        game.model.seats.forEach { SpyRing.project(game, Viewer.Player(it)).xray shouldBe null }
        val over = SpyRing.playout(3, config(), seed = 2, maxSteps = 2_000).final
        over.outcome.shouldNotBeNull()
        SpyRing.project(over, Viewer.Observer).xray.shouldNotBeNull().hunches.shouldBeEmpty()
    }
})
