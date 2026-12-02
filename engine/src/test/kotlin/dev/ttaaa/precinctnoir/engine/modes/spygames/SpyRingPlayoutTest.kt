package dev.ttaaa.precinctnoir.engine.modes.spygames

import dev.ttaaa.precinctnoir.engine.ModeRegistry
import dev.ttaaa.precinctnoir.engine.core.api.AnyResult
import dev.ttaaa.precinctnoir.engine.core.api.ApplyResult
import dev.ttaaa.precinctnoir.engine.core.api.Command
import dev.ttaaa.precinctnoir.engine.core.api.Rejection
import dev.ttaaa.precinctnoir.engine.core.board.Axis
import dev.ttaaa.precinctnoir.engine.core.board.CollapseDirection
import dev.ttaaa.precinctnoir.engine.core.board.Line
import dev.ttaaa.precinctnoir.engine.core.events.Audience
import dev.ttaaa.precinctnoir.engine.core.ids.Roster
import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.ids.SuspectId
import dev.ttaaa.precinctnoir.engine.core.legal.Choice
import dev.ttaaa.precinctnoir.engine.core.legal.CollapseChoice
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftChoice
import dev.ttaaa.precinctnoir.engine.core.legal.SimpleChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetChoice
import dev.ttaaa.precinctnoir.engine.core.persist.EngineJson
import dev.ttaaa.precinctnoir.engine.core.rng.Rng
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.testing.CardLedger
import dev.ttaaa.precinctnoir.engine.testing.isSatisfiable
import dev.ttaaa.precinctnoir.engine.testing.playout
import dev.ttaaa.precinctnoir.engine.testing.replay
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.booleans.shouldBeTrue
import io.kotest.matchers.shouldBe
import io.kotest.matchers.types.shouldBeInstanceOf
import kotlinx.serialization.json.JsonObject

private val stateSerializer = SpyState.serializer(SpyRingModel.serializer(), SpyRingStep.serializer())

private fun SpyState.json(): String = EngineJson.encodeToString(stateSerializer, this)

/** Table sizes and variants the playouts cycle through. */
private val tables: List<Pair<Int, JsonObject>> = listOf(
    3 to config(), 4 to config(), 5 to config(), 6 to config("teamSeed" to 3L), 8 to config(),
    9 to config("teamsShareIdentities" to true), 7 to config("sevenPlayers" to true), 6 to config("forceFreeForAll" to true),
)

/** Every place a Spy Ring card can be. */
private fun ledger(m: SpyRingModel): Map<String, List<SuspectId>> = mapOf(
    "deck" to m.deck.cards,
    "identities" to m.identities,
    "trophies" to m.sides.flatMap(Side::trophies),
    "discard" to m.discard,
)

/** Random but well-formed junk a hostile client might send. */
private fun junk(rng: Rng): Choice {
    val id = SuspectId(rng.nextInt(Roster.SIZE))
    val action = listOf("catch", "interrogate", "shift", "collapse", "stop_collapsing", "kill", "hack").let { it[rng.nextInt(it.size)] }
    return when (rng.nextInt(4)) {
        0 -> SimpleChoice(action)
        1 -> TargetChoice(action, id)
        2 -> ShiftChoice(action, Line(if (rng.nextInt(2) == 0) Axis.ROW else Axis.COLUMN, rng.nextInt(11) - 2), rng.nextInt(9) - 4)
        else -> CollapseChoice(action, CollapseDirection.entries[rng.nextInt(2)], List(rng.nextInt(8)) { id })
    }
}

class SpyRingPlayoutTest : FunSpec({

    test("random playouts keep every invariant, at every table size") {
        for ((t, table) in tables.withIndex()) {
            val (players, cfg) = table
            val fuzz = Rng.seeded(t * 31L)
            repeat(4) { game ->
                val seed = t * 1_000L + game
                val result = SpyRing.playout(players, cfg, seed, maxSteps = 400) { step ->
                    val m = step.after.model
                    // Each card is in exactly one place.
                    CardLedger.assertEachCardOnce(m.board.suspects + m.board.removed, ledger(m))
                    // Only catches kill: every dead or removed suspect is a trophy.
                    m.sides.sumOf { it.trophies.size } shouldBe m.board.cells.count { !it.alive } + m.board.removed.size
                    // Every spy is a distinct living suspect, and so is every card left in the deck.
                    m.identities.toSet().size shouldBe players
                    m.identities.all(m.board::isAlive).shouldBeTrue()
                    m.deck.cards.all(m.board::isAlive).shouldBeTrue()
                    // Nobody passes the goal without the game ending.
                    val best = m.sides.maxOf { it.trophies.size }
                    if (step.after.outcome == null) (best < m.trophiesToWin).shouldBeTrue() else best shouldBe m.trophiesToWin
                    // Snapshot round-trip.
                    EngineJson.decodeFromString(stateSerializer, step.after.json()) shouldBe step.after
                    // Events: numbered in order; identities go to single players only.
                    step.events.map { it.n } shouldBe step.events.indices.toList()
                    step.events.forEach { record ->
                        val private = record.event is SpyRingEvent.YourIdentity || record.event is SpyRingEvent.PartnerIdentity
                        (record.audience is Audience.ToPlayer) shouldBe private
                    }
                    step.after.agenda.pending?.let { pending ->
                        pending.actor shouldBe m.order[m.current]
                        val menu = SpyRing.legalActions(step.after, Viewer.Player(pending.actor))
                        menu.isNotEmpty().shouldBeTrue()
                        menu.all { it.isSatisfiable() }.shouldBeTrue()
                        menu.map { it.action }.toSet().size shouldBe menu.size
                        repeat(2) {
                            val reply = SpyRing.apply(step.after, Command(pending.actor, pending.id, junk(fuzz)))
                            if (reply is ApplyResult.Rejected) reply.reason shouldBe Rejection.ILLEGAL_INPUT
                        }
                        val other = Seat((pending.actor.index + 1) % players)
                        SpyRing.apply(step.after, Command(other, pending.id, junk(fuzz))) shouldBe
                            ApplyResult.Rejected(Rejection.NOT_YOUR_DECISION)
                        SpyRing.apply(step.after, Command(pending.actor, pending.id - 1, junk(fuzz))) shouldBe
                            ApplyResult.Rejected(Rejection.STALE_DECISION)
                    }
                }
                SpyRing.replay(players, cfg, seed, result.commands).json() shouldBe result.final.json()
            }
        }
    }

    test("random games end with a winning side at every table size") {
        for ((t, table) in tables.withIndex()) {
            val (players, cfg) = table
            repeat(3) { game ->
                val final = SpyRing.playout(players, cfg, seed = 500L + t * 10 + game, maxSteps = 50_000).final
                val outcome = checkNotNull(final.outcome) { "$players spies ($cfg) didn't finish" }
                outcome.reason shouldBe SpyRing.Reasons.TROPHIES
                final.model.sides.single { it.seats == outcome.winners }.trophies.size shouldBe final.model.trophiesToWin
            }
        }
    }

    test("the erased JSON boundary plays a whole game and restores from every snapshot") {
        val mode = ModeRegistry.byId(SpyRing.id)!!
        val cfg = config("teamSeed" to 9L)
        val typed = SpyRing.playout(6, cfg, seed = 99, maxSteps = 50_000)
        var game = mode.setup(6, cfg, 99).game
        for (command in typed.commands) {
            val json = EngineJson.encodeToJsonElement(Command.serializer(), command)
            game = mode.apply(game, json).shouldBeInstanceOf<AnyResult.Accepted>().game
            game = mode.decode(mode.encode(game), mode.schemaVersion)
        }
        mode.encode(game) shouldBe EngineJson.encodeToJsonElement(stateSerializer, typed.final)
        mode.status(game).outcome shouldBe typed.final.outcome
        mode.allowsPlayers(7, config()) shouldBe false
        mode.tableConfig(4) shouldBe config("teamSeed" to 4L)
    }
})
