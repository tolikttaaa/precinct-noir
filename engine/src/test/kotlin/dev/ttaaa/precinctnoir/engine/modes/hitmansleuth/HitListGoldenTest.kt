package dev.ttaaa.precinctnoir.engine.modes.hitmansleuth

import dev.ttaaa.precinctnoir.engine.core.persist.EngineJson
import dev.ttaaa.precinctnoir.engine.core.persist.Migrations
import dev.ttaaa.precinctnoir.engine.core.rules.Leads
import dev.ttaaa.precinctnoir.engine.testing.playout
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import java.io.File

private val pretty = Json(EngineJson) { prettyPrint = true }

/**
 * Pins the persisted JSON shape of schema v2. If this fails, the snapshot format changed: bump
 * `HitList.schemaVersion`, add a Migration from the old shape, and keep this file as the v2 fixture.
 * v1 (before `leads`) is kept to prove old snapshots still restore.
 */
class HitListGoldenTest : FunSpec({

    val serializer = HitState.serializer(HitListModel.serializer(), HitListStep.serializer())
    val fixture = "/golden/hitman_sleuth/v2.json"

    fun scripted(): HitState = HitList.playout(
        2,
        buildJsonObject {
            put("hitmanSeat", JsonPrimitive(1))
            put("hitListVisibleToHitman", JsonPrimitive(true))
        },
        seed = 20261202,
        maxSteps = 14,
    ).final

    test("a scripted game serializes exactly like the v2 fixture") {
        val actual = pretty.encodeToString(serializer, scripted())
        val expected = javaClass.getResource(fixture)?.readText()
        if (expected != actual) {
            File("build/golden-actual/hitman_sleuth").mkdirs()
            File("build/golden-actual/hitman_sleuth/v2.json").writeText(actual)
        }
        actual shouldBe expected
    }

    test("the v2 fixture still decodes to the same game") {
        val expected = javaClass.getResource(fixture)!!.readText()
        pretty.decodeFromString(serializer, expected) shouldBe scripted()
        EngineJson.parseToJsonElement(expected) as JsonObject
    }

    test("a v1 snapshot, saved before leads, restores with nothing learned") {
        val v1 = EngineJson.parseToJsonElement(javaClass.getResource("/golden/hitman_sleuth/v1.json")!!.readText()) as JsonObject
        val upgraded = Migrations.upgrade(v1, 1, HitList.schemaVersion, HitList.migrations)
        val restored = EngineJson.decodeFromJsonElement(serializer, upgraded)
        restored.model.leads shouldBe Leads()
        restored shouldBe scripted().let { it.copy(model = it.model.copy(leads = Leads())) }
    }
})
