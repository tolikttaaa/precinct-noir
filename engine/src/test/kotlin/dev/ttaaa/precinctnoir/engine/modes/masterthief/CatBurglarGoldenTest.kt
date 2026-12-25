package dev.ttaaa.precinctnoir.engine.modes.masterthief

import dev.ttaaa.precinctnoir.engine.core.persist.EngineJson
import dev.ttaaa.precinctnoir.engine.testing.playout
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import java.io.File

private val pretty = Json(EngineJson) { prettyPrint = true }

/**
 * Pins the persisted JSON shape of schema v1. If this fails, the snapshot format changed: bump
 * `CatBurglar.schemaVersion`, add a Migration from the old shape, and keep this file as the v1 fixture.
 */
class CatBurglarGoldenTest : FunSpec({

    val serializer = CatState.serializer(CatBurglarModel.serializer(), CatBurglarStep.serializer())
    val fixture = "/golden/master_thief/v1.json"

    fun scripted(): CatState = CatBurglar.playout(
        2,
        buildJsonObject {
            put("thiefSeat", JsonPrimitive(1))
            put("chiefChoosesOfficers", JsonPrimitive(true))
            put("matchPlay", JsonPrimitive(true))
        },
        seed = 20261225,
        maxSteps = 16,
    ).final

    test("a scripted game serializes exactly like the v1 fixture") {
        val actual = pretty.encodeToString(serializer, scripted())
        val expected = javaClass.getResource(fixture)?.readText()
        if (expected != actual) {
            File("build/golden-actual/master_thief").mkdirs()
            File("build/golden-actual/master_thief/v1.json").writeText(actual)
        }
        actual shouldBe expected
    }

    test("the v1 fixture still decodes to the same game") {
        val expected = javaClass.getResource(fixture)!!.readText()
        pretty.decodeFromString(serializer, expected) shouldBe scripted()
    }
})
