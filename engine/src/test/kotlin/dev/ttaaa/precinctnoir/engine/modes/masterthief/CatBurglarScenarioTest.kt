package dev.ttaaa.precinctnoir.engine.modes.masterthief

import dev.ttaaa.precinctnoir.engine.core.board.Axis
import dev.ttaaa.precinctnoir.engine.core.board.Line
import dev.ttaaa.precinctnoir.engine.core.flow.Outcome
import dev.ttaaa.precinctnoir.engine.core.legal.PickChoice
import dev.ttaaa.precinctnoir.engine.core.legal.PickOpt
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftChoice
import dev.ttaaa.precinctnoir.engine.core.legal.SimpleChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetOpt
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglar.Actions
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglar.Reasons
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldContain
import io.kotest.matchers.collections.shouldNotContain
import io.kotest.matchers.shouldBe
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

/** Short games played through, each pinning what a player would watch for. */
class CatBurglarScenarioTest : FunSpec({

    test("a real deal: the Thief picks, and the first move is theirs") {
        val start = CatBurglar.setup(2, buildJsonObject { put("thiefSeat", JsonPrimitive(0)) }, seed = 2026).state
        val pick = start.option<PickOpt>(Actions.CHOOSE_IDENTITY)
        val ready = start.act(PickChoice(Actions.CHOOSE_IDENTITY, listOf(pick.cards.first()))).state
        ready.actor shouldBe THIEF
        ready.actions() shouldContain Actions.STEAL
    }

    test("the Thief robs the last houses on the block and wins") {
        val one = cat(board = cityWithTreasureOn(11, 13)).act(TargetChoice(Actions.STEAL, s(11)))
        val chiefShifts = one.state.act(ShiftChoice(Actions.SHIFT, Line(Axis.ROW, 4), 1))
        chiefShifts.state.act(TargetChoice(Actions.STEAL, s(13))).state.outcome shouldBe Outcome(listOf(THIEF), Reasons.ALL_STOLEN)
    }

    test("a steal gives the Thief away; a disguise slips the net before the arrest") {
        // The Thief at 7 robs 8, next to the plainclothes officer at 2. 7 is in reach.
        val stole = cat(thief = 7, hand = listOf(6, 18)).act(TargetChoice(Actions.STEAL, s(8)))
        stole.state.option<TargetOpt>(Actions.ACCUSE).targets shouldContain s(7)
        // The Chief shifts instead; the Thief now disguises as 18, out of reach.
        val shifted = stole.state.act(ShiftChoice(Actions.SHIFT, Line(Axis.COLUMN, 4), 1))
        val slipped = shifted.state.act(PickChoice(Actions.DISGUISE, listOf(s(18))))
        slipped.state.act(TargetChoice(Actions.ACCUSE, s(7))).state.outcome shouldBe null
    }

    test("swearing in moves an officer next to the Thief, at the cost of a free treasure") {
        // Deck top 13 is next to the Thief at 12. The Chief dismisses 0 and keeps 13.
        val sworn = cat(toMove = THIEF, deck = listOf(13, 21)).act(ShiftChoice(Actions.SHIFT, Line(Axis.ROW, 4), 1)).state
            .act(SimpleChoice(Actions.SWEAR_IN)).state
            .act(PickChoice(Actions.DISMISS, listOf(s(0)))).state
        val grabbed = sworn.act(TargetChoice(Actions.GRAB, s(4)))
        grabbed.model.stolen shouldBe 1
        val thiefSteals = grabbed.state.act(TargetChoice(Actions.STEAL, s(12)))
        thiefSteals.state.option<TargetOpt>(Actions.ACCUSE).targets shouldContain s(12)
        thiefSteals.state.option<TargetOpt>(Actions.ACCUSE).targets shouldNotContain s(5)
        thiefSteals.state.act(TargetChoice(Actions.ACCUSE, s(12))).state.outcome shouldBe Outcome(listOf(CHIEF), Reasons.THIEF_CAUGHT)
    }
})
