package dev.ttaaa.precinctnoir.engine.modes.masterthief

import dev.ttaaa.precinctnoir.engine.ModeRegistry
import dev.ttaaa.precinctnoir.engine.core.api.AnyResult
import dev.ttaaa.precinctnoir.engine.core.api.ApplyResult
import dev.ttaaa.precinctnoir.engine.core.api.Command
import dev.ttaaa.precinctnoir.engine.core.api.Rejection
import dev.ttaaa.precinctnoir.engine.core.board.Axis
import dev.ttaaa.precinctnoir.engine.core.board.Line
import dev.ttaaa.precinctnoir.engine.core.board.TokenKind
import dev.ttaaa.precinctnoir.engine.core.events.Audience
import dev.ttaaa.precinctnoir.engine.core.ids.Roster
import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.ids.SuspectId
import dev.ttaaa.precinctnoir.engine.core.legal.Choice
import dev.ttaaa.precinctnoir.engine.core.legal.PickChoice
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
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

private val stateSerializer = CatState.serializer(CatBurglarModel.serializer(), CatBurglarStep.serializer())

private fun CatState.json(): String = EngineJson.encodeToString(stateSerializer, this)

/** Every place a Cat Burglar card can be. Uniformed officers are cards laid on their suspects. */
private fun ledger(m: CatBurglarModel): Map<String, List<SuspectId>> = mapOf(
    "deck" to m.deck.cards,
    "discard" to m.discard,
    "identities" to m.secrets.mapNotNull { it.identity },
    "hands" to m.secrets.flatMap { it.hand },
    "uniformed" to m.uniformed,
)

/** Random but well-formed junk a hostile client might send. */
private fun junk(rng: Rng): Choice {
    val id = SuspectId(rng.nextInt(Roster.SIZE))
    val action = listOf("steal", "disguise", "accuse", "swear_in", "dismiss", "grab", "shift", "choose_identity", "choose_officer", "hack")
        .let { it[rng.nextInt(it.size)] }
    return when (rng.nextInt(4)) {
        0 -> SimpleChoice(action)
        1 -> TargetChoice(action, id)
        2 -> ShiftChoice(action, Line(if (rng.nextInt(2) == 0) Axis.ROW else Axis.COLUMN, rng.nextInt(9) - 2), rng.nextInt(9) - 4)
        else -> PickChoice(action, List(rng.nextInt(3)) { SuspectId(rng.nextInt(Roster.SIZE)) })
    }
}

private val configs = listOf(
    JsonObject(emptyMap()),
    buildJsonObject { put("chiefChoosesOfficers", JsonPrimitive(true)) },
    buildJsonObject { put("matchPlay", JsonPrimitive(true)) },
)

class CatBurglarPlayoutTest : FunSpec({

    test("random playouts keep every invariant (~2 000 commands per seed)") {
        for (seed in 1L..6L) {
            var commands = 0
            var game = 0L
            val fuzz = Rng.seeded(seed * 37)
            while (commands < 2_000) {
                val config = configs[(game % configs.size).toInt()]
                val result = CatBurglar.playout(2, config, seed = seed * 10_000 + game, maxSteps = 600) { step ->
                    val m = step.after.model
                    // Each card is in exactly one place, and nobody ever dies or leaves the city.
                    CardLedger.assertEachCardOnce(m.board.suspects, ledger(m))
                    m.board.living().size shouldBe 25
                    // Two uniformed officers once posted, three only while the Chief picks one to dismiss.
                    val dismissing = step.after.agenda.pending?.prompt == CatBurglar.Prompts.DISMISS
                    m.uniformed.size shouldBe if (m.plainclothes == null) 0 else if (dismissing) 3 else 2
                    // Treasure only ever goes down.
                    (m.stolen >= step.before.model.stolen).shouldBeTrue()
                    m.stolen shouldBe 25 - m.board.tokenCount(TokenKind.TREASURE)
                    m.secret(m.thief).let { (listOfNotNull(it.identity) + it.hand).size shouldBe if (m.plainclothes == null) 0 else 3 }
                    // Snapshot round-trip.
                    EngineJson.decodeFromString(stateSerializer, step.after.json()) shouldBe step.after
                    // Events: numbered in order; private payloads go to exactly one player.
                    step.events.map { it.n } shouldBe step.events.indices.toList()
                    step.events.forEach { record ->
                        val private = record.event is CatBurglarEvent.YouDrew ||
                            record.event is CatBurglarEvent.YourIdentity ||
                            record.event is CatBurglarEvent.YourOfficer
                        (record.audience is Audience.ToPlayer) shouldBe private
                    }
                    // Whoever must act next always has a satisfiable menu, and junk is refused.
                    step.after.agenda.pending?.let { pending ->
                        val menu = CatBurglar.legalActions(step.after, Viewer.Player(pending.actor))
                        menu.isNotEmpty().shouldBeTrue()
                        menu.all { it.isSatisfiable() }.shouldBeTrue()
                        menu.map { it.action }.toSet().size shouldBe menu.size
                        repeat(3) {
                            val reply = CatBurglar.apply(step.after, Command(pending.actor, pending.id, junk(fuzz)))
                            if (reply is ApplyResult.Rejected) reply.reason shouldBe Rejection.ILLEGAL_INPUT
                        }
                        val other = Seat(1 - pending.actor.index)
                        CatBurglar.apply(step.after, Command(other, pending.id, junk(fuzz))) shouldBe
                            ApplyResult.Rejected(Rejection.NOT_YOUR_DECISION)
                    }
                }
                // Replaying the same commands from the same seed reproduces the game byte for byte.
                CatBurglar.replay(2, config, seed * 10_000 + game, result.commands).json() shouldBe result.final.json()
                commands += result.commands.size
                game++
            }
        }
    }

    test("random games end, both ways") {
        val reasons = (1L..100L).map { CatBurglar.playout(2, configs[(it % 2).toInt()], it, maxSteps = 20_000).final.outcome?.reason }
        reasons.all { it != null }.shouldBeTrue()
        reasons.toSet() shouldBe setOf(CatBurglar.Reasons.ALL_STOLEN, CatBurglar.Reasons.THIEF_CAUGHT)
    }

    test("a random match plays both games through the rematch config") {
        val match = buildJsonObject { put("matchPlay", JsonPrimitive(true)) }
        for (seed in 1L..20L) {
            val first = CatBurglar.playout(2, match, seed, maxSteps = 20_000).final
            val next = JsonObject(match + CatBurglar.rematchConfig(first))
            val second = CatBurglar.playout(2, next, seed + 100, maxSteps = 20_000).final
            second.model.thief shouldBe first.model.chief
            second.model.firstGame shouldBe FirstGame(first.model.thief.index, first.model.stolen)
            val hauls = mapOf(first.model.thief to first.model.stolen, second.model.thief to second.model.stolen)
            val outcome = second.outcome!!
            when {
                hauls.values.toSet().size == 1 -> outcome.winners shouldBe emptyList()
                else -> outcome.winners shouldBe listOf(hauls.maxBy { it.value }.key)
            }
        }
    }

    test("the erased JSON boundary plays a whole game and restores from every snapshot") {
        val mode = ModeRegistry.byId(CatBurglar.id)!!
        val config = configs[1]
        val typed = CatBurglar.playout(2, config, seed = 99, maxSteps = 20_000)
        var game = mode.setup(2, config, 99).game
        for (command in typed.commands) {
            val json = EngineJson.encodeToJsonElement(Command.serializer(), command)
            game = mode.apply(game, json).shouldBeInstanceOf<AnyResult.Accepted>().game
            game = mode.decode(mode.encode(game), mode.schemaVersion)
        }
        mode.encode(game) shouldBe EngineJson.encodeToJsonElement(stateSerializer, typed.final)
        mode.status(game).outcome shouldBe typed.final.outcome
    }
})
