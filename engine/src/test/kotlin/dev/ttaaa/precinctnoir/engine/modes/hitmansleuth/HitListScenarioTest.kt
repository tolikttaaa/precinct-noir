package dev.ttaaa.precinctnoir.engine.modes.hitmansleuth

import dev.ttaaa.precinctnoir.engine.core.board.Axis
import dev.ttaaa.precinctnoir.engine.core.board.Line
import dev.ttaaa.precinctnoir.engine.core.flow.Outcome
import dev.ttaaa.precinctnoir.engine.core.legal.PickChoice
import dev.ttaaa.precinctnoir.engine.core.legal.PickOpt
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftChoice
import dev.ttaaa.precinctnoir.engine.core.legal.SimpleChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetOpt
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitList.Actions
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitList.Reasons
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Exonerated
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldContain
import io.kotest.matchers.shouldBe
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

/** Short games played through, each pinning what a player would watch for. */
class HitListScenarioTest : FunSpec({

    test("a real deal: the Sleuth picks, and the Hitman's first move is theirs") {
        val start = HitList.setup(2, buildJsonObject { put("hitmanSeat", JsonPrimitive(0)) }, seed = 2026).state
        val pick = start.option<PickOpt>(Actions.CHOOSE_IDENTITY)
        val ready = start.act(PickChoice(Actions.CHOOSE_IDENTITY, listOf(pick.cards.first()))).state
        ready.actor shouldBe HITMAN
        ready.actions() shouldContain Actions.SHIFT
    }

    test("the Hitman works down a short list and wins") {
        // Targets 13 then 11, both next to the Hitman at 12.
        val first = hit(target = 13, list = listOf(11)).act(TargetChoice(Actions.KILL, s(13)))
        first.model.target shouldBe s(11)
        val sleuthMoves = first.state.act(ShiftChoice(Actions.SHIFT, Line(Axis.ROW, 4), 1))
        val last = sleuthMoves.state.act(TargetChoice(Actions.KILL, s(11)))
        last.state.outcome shouldBe Outcome(listOf(HITMAN), Reasons.LIST_COMPLETE)
    }

    test("the Sleuth narrows the Hitman down with Exonerate, then exposes them") {
        // The Sleuth (6) places 7: the Hitman (12) is next to it; then the Hitman shifts away and back is not
        // needed: 12 is still in N[6], so the Sleuth exposes it.
        val sleuthTurn = hit(toMove = SLEUTH, sleuth = 6, hand = listOf(7, 2))
        val placed = sleuthTurn.act(SimpleChoice(Actions.EXONERATE)).state.act(PickChoice(Actions.EXONERATE_PLACE, listOf(s(7))))
        placed.public.first() shouldBe Exonerated(SLEUTH, s(7), placed = true, hitmanAdjacent = true)
        val hitmanShifts = placed.state.act(ShiftChoice(Actions.SHIFT, Line(Axis.ROW, 4), 1)).state
        hitmanShifts.option<TargetOpt>(Actions.EXPOSE).targets shouldContain s(12)
        hitmanShifts.act(TargetChoice(Actions.EXPOSE, s(12))).state.outcome shouldBe Outcome(listOf(SLEUTH), Reasons.HITMAN_EXPOSED)
    }

    test("an escape lengthens the list, and a wrong expose shortens it again") {
        val escaped = hit(deck = listOf(20, 21, 5)).act(SimpleChoice(Actions.ESCAPE))
        escaped.model.hitList.size shouldBe 3
        val wrong = escaped.state.act(TargetChoice(Actions.EXPOSE, s(1)))
        wrong.model.hitList.size shouldBe 2
        wrong.model.deck.cards.last() shouldBe s(21)
    }
})
