package dev.ttaaa.precinctnoir.engine.modes.spygames

import dev.ttaaa.precinctnoir.engine.core.persist.EngineJson
import dev.ttaaa.precinctnoir.engine.core.persist.Migrations
import dev.ttaaa.precinctnoir.engine.core.rules.Leads
import dev.ttaaa.precinctnoir.engine.testing.playout
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import java.io.File

private val pretty = Json(EngineJson) { prettyPrint = true }

/**
 * Pins the persisted JSON shape of schema v2. If this fails, the snapshot format changed: bump
 * `SpyRing.schemaVersion`, add a Migration from the old shape, and keep this file as the v2 fixture.
 * v1 (before `leads`) is kept to prove old snapshots still restore.
 */
class SpyRingGoldenTest : FunSpec({

    val serializer = SpyState.serializer(SpyRingModel.serializer(), SpyRingStep.serializer())
    val fixture = "/golden/spy_games/v2.json"

    /** A team game far enough in to hold trophies, a discard-free deck and a last shift. */
    fun scripted(): SpyState = SpyRing.playout(6, config("teamSeed" to 20261202L), seed = 20261202, maxSteps = 40).final

    test("a scripted game serializes exactly like the v2 fixture") {
        val actual = pretty.encodeToString(serializer, scripted())
        val expected = javaClass.getResource(fixture)?.readText()
        if (expected != actual) {
            File("build/golden-actual/spy_games").mkdirs()
            File("build/golden-actual/spy_games/v2.json").writeText(actual)
        }
        actual shouldBe expected
    }

    test("the v2 fixture still decodes to the same game") {
        val expected = javaClass.getResource(fixture)!!.readText()
        pretty.decodeFromString(serializer, expected) shouldBe scripted()
    }

    test("a v1 snapshot, saved before leads, restores with nothing learned") {
        val v1 = EngineJson.parseToJsonElement(javaClass.getResource("/golden/spy_games/v1.json")!!.readText()) as JsonObject
        val upgraded = Migrations.upgrade(v1, 1, SpyRing.schemaVersion, SpyRing.migrations)
        val restored = EngineJson.decodeFromJsonElement(serializer, upgraded)
        restored.model.leads shouldBe Leads()
        restored shouldBe scripted().let { it.copy(model = it.model.copy(leads = Leads())) }
    }
})
