package dev.ttaaa.precinctnoir.engine.modes.hitmansleuth

import dev.ttaaa.precinctnoir.engine.core.api.Rejection
import dev.ttaaa.precinctnoir.engine.core.board.Axis
import dev.ttaaa.precinctnoir.engine.core.board.CollapseDirection
import dev.ttaaa.precinctnoir.engine.core.board.Line
import dev.ttaaa.precinctnoir.engine.core.board.ShiftMove
import dev.ttaaa.precinctnoir.engine.core.board.ShiftRecord
import dev.ttaaa.precinctnoir.engine.core.flow.Outcome
import dev.ttaaa.precinctnoir.engine.core.flow.PendingKind
import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.legal.CollapseChoice
import dev.ttaaa.precinctnoir.engine.core.legal.PickChoice
import dev.ttaaa.precinctnoir.engine.core.legal.PickOpt
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftChoice
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftOpt
import dev.ttaaa.precinctnoir.engine.core.legal.SimpleChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetOpt
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitList.Actions
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitList.Prompts
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitList.Reasons
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.CardsDrawn
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Collapsed
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Escaped
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Exonerated
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Exposed
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.GameOver
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.GameStarted
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.IdentityChosen
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Killed
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.ListCardReturned
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Nudged
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.Shifted
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.TargetRevealed
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.TurnStarted
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.YouDrew
import dev.ttaaa.precinctnoir.engine.modes.hitmansleuth.HitListEvent.YourIdentity
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.collections.shouldContain
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.collections.shouldNotContain
import io.kotest.matchers.nulls.shouldBeNull
import io.kotest.matchers.shouldBe
import io.kotest.matchers.shouldNotBe
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

private val noConfig = JsonObject(emptyMap())
private val row2 = Line(Axis.ROW, 2)

class HitListRulesTest : FunSpec({

    context("setup") {
        test("deals a 5x5 city, a list of 4 with the first face up, the Hitman's identity and the Sleuth's 3 cards") {
            val start = HitList.setup(2, noConfig, seed = 42)
            val m = start.state.model
            (m.board.rows to m.board.cols) shouldBe (5 to 5)
            m.board.living().size shouldBe 25
            m.hitList.size shouldBe 3
            m.target shouldNotBe null
            m.secret(m.sleuth).hand.size shouldBe 3
            m.sleuthIdentity.shouldBeNull()
            m.deck.size shouldBe 25 - 4 - 1 - 3
            (m.deck.cards + m.hitList + m.target!! + m.hitmanIdentity + m.secret(m.sleuth).hand).toSet() shouldBe m.board.suspects.toSet()
            start.state.agenda.pending!!.let {
                it.actor shouldBe m.sleuth
                it.kind shouldBe PendingKind.SETUP
                it.prompt shouldBe Prompts.CHOOSE_IDENTITY
            }
            start.events.map { it.event } shouldContainExactly listOf(
                GameStarted(m.hitman, m.sleuth, 4),
                YourIdentity(m.hitmanIdentity),
                TargetRevealed(m.target, emptyList(), 3),
                CardsDrawn(m.sleuth, 3),
                YouDrew(m.secret(m.sleuth).hand),
            )
        }

        test("the same seed deals the same game; roles are random across seeds; hitmanSeat fixes them") {
            HitList.setup(2, noConfig, 7) shouldBe HitList.setup(2, noConfig, 7)
            (1L..40L).map { HitList.setup(2, noConfig, it).state.model.hitman }.toSet() shouldBe setOf(Seat(0), Seat(1))
            for (seat in 0..1) {
                val config = buildJsonObject { put("hitmanSeat", JsonPrimitive(seat)) }
                HitList.setup(2, config, 3).state.model.hitman shouldBe Seat(seat)
            }
            shouldThrow<IllegalArgumentException> { HitList.setup(2, buildJsonObject { put("hitmanSeat", JsonPrimitive(2)) }, 1) }
        }

        test("the Sleuth keeps one card as identity and two as a hand, then the Hitman takes turn 1") {
            val start = HitList.setup(2, buildJsonObject { put("hitmanSeat", JsonPrimitive(0)) }, seed = 5).state
            val hand = start.model.secret(SLEUTH).hand
            start.option<PickOpt>(Actions.CHOOSE_IDENTITY).cards shouldBe hand
            val after = start.act(PickChoice(Actions.CHOOSE_IDENTITY, listOf(hand[1])))
            after.model.sleuthIdentity shouldBe hand[1]
            after.model.secret(SLEUTH).hand shouldBe hand - hand[1]
            after.public shouldContainExactly listOf(IdentityChosen(SLEUTH), TurnStarted(HITMAN, 1))
            after.privateTo(SLEUTH) shouldContainExactly listOf(YourIdentity(hand[1]))
            after.pending!!.let { it.actor shouldBe HITMAN; it.prompt shouldBe Prompts.TURN }
        }

        test("a rematch swaps roles and keeps the lobby's switches") {
            val start = HitList.setup(2, buildJsonObject { put("hitmanSeat", JsonPrimitive(1)) }, seed = 5).state
            HitList.rematchConfig(start) shouldBe buildJsonObject { put("hitmanSeat", JsonPrimitive(0)) }
        }
    }

    context("the Hitman's turn") {
        test("offers shift, kill in N(Hitman) and escape; collapse only when the city qualifies") {
            val state = hit()
            state.actions() shouldBe listOf(Actions.SHIFT, Actions.KILL, Actions.ESCAPE)
            state.option<TargetOpt>(Actions.KILL).targets shouldContainExactlyInAnyOrder ids(6, 7, 8, 11, 13, 16, 17, 18)
        }

        test("KI-4: only living neighbours can be killed, never the Hitman") {
            val board = """
                 0  1  2  3  4
                 5  6x 7  8  9
                10 11 12 13 14
                15 16 17 18 19
                20 21 22 23 24
            """
            val kill = hit(board = board).option<TargetOpt>(Actions.KILL)
            kill.targets shouldNotContain s(6)
            kill.targets shouldNotContain s(12)
        }

        test("HS-3: escape needs two cards in the deck") {
            hit(deck = listOf(20)).actions() shouldNotContain Actions.ESCAPE
            hit(deck = emptyList()).actions() shouldNotContain Actions.ESCAPE
        }

        test("a kill of a bystander ends the turn") {
            val after = hit().act(TargetChoice(Actions.KILL, s(7)))
            after.model.board.isAlive(s(7)) shouldBe false
            after.public shouldContainExactly listOf(Killed(HITMAN, s(7), fromHand = false, wasTarget = false, sleuthHit = false), TurnStarted(SLEUTH, 4))
            after.model.turn shouldBe 4
        }

        test("HS-5 (1): a victim in the Sleuth's hand is discarded face-up, with no replacement") {
            val after = hit(hand = listOf(7, 2)).act(TargetChoice(Actions.KILL, s(7)))
            after.model.secret(SLEUTH).hand shouldBe ids(2)
            after.model.discard shouldBe ids(7)
            after.public.first() shouldBe Killed(HITMAN, s(7), fromHand = true, wasTarget = false, sleuthHit = false)
        }

        test("HS-5 (2): killing the target crosses it off and turns up the next list card") {
            val after = hit(target = 13).act(TargetChoice(Actions.KILL, s(13)))
            after.model.target shouldBe s(23)
            after.model.hitList shouldBe ids(22)
            after.model.struck shouldBe ids(13)
            after.public.take(2) shouldContainExactly listOf(
                Killed(HITMAN, s(13), fromHand = false, wasTarget = true, sleuthHit = false),
                TargetRevealed(s(23), emptyList(), 1),
            )
        }

        test("HS-2: dead list cards are crossed off on the way to the next living one") {
            val board = """
                 0  1  2  3  4
                 5  6  7  8  9
                10 11 12 13 14
                15 16 17 18 19
                20 21 22 23x 24
            """
            val after = hit(board = board, target = 13).act(TargetChoice(Actions.KILL, s(13)))
            after.model.target shouldBe s(22)
            after.model.struck shouldBe ids(13, 23)
            after.public[1] shouldBe TargetRevealed(s(22), ids(23), 0)
        }

        test("the Hitman wins when the last target dies, dead leftovers included") {
            val board = """
                 0  1  2  3  4
                 5  6  7  8  9
                10 11 12 13 14
                15 16 17 18 19
                20 21 22x 23x 24
            """
            val after = hit(board = board, target = 13).act(TargetChoice(Actions.KILL, s(13)))
            after.state.outcome shouldBe Outcome(listOf(HITMAN), Reasons.LIST_COMPLETE)
            after.model.target.shouldBeNull()
            after.public[1] shouldBe TargetRevealed(null, ids(23, 22), 0)
            after.public.last() shouldBe GameOver(after.state.outcome!!, HitReveal(listOf(
                HitSeatReveal(HITMAN, HitListRole.HITMAN, s(12), emptyList()),
                HitSeatReveal(SLEUTH, HitListRole.SLEUTH, s(0), ids(1, 2)),
            ), emptyList()))
        }

        test("HS-5 (3): killing the Sleuth's identity is announced, and the Sleuth picks a new one from the hand") {
            val after = hit(sleuth = 13).act(TargetChoice(Actions.KILL, s(13)))
            after.public shouldContainExactly listOf(Killed(HITMAN, s(13), fromHand = false, wasTarget = false, sleuthHit = true))
            after.model.sleuthIdentity.shouldBeNull()
            after.model.discard shouldBe ids(13)
            after.pending!!.let {
                it.actor shouldBe SLEUTH
                it.kind shouldBe PendingKind.FORCED
                it.prompt shouldBe Prompts.NEW_IDENTITY
            }
            val picked = after.state.act(PickChoice(Actions.CHOOSE_IDENTITY, listOf(s(2))))
            picked.model.sleuthIdentity shouldBe s(2)
            picked.model.secret(SLEUTH).hand shouldBe ids(1)
            picked.public shouldContainExactly listOf(IdentityChosen(SLEUTH), TurnStarted(SLEUTH, 4))
        }

        test("HS-5 (3): with an empty hand, the Hitman wins") {
            val after = hit(sleuth = 13, hand = emptyList()).act(TargetChoice(Actions.KILL, s(13)))
            after.state.outcome shouldBe Outcome(listOf(HITMAN), Reasons.SLEUTH_ELIMINATED)
        }

        test("HS-6: only living hand cards can become the identity; a hand of dead cards loses") {
            val board = """
                 0  1x 2  3  4
                 5  6  7  8  9
                10 11 12 13 14
                15 16 17 18 19
                20 21 22 23 24
            """
            val picking = hit(board = board, sleuth = 13).act(TargetChoice(Actions.KILL, s(13))).state
            picking.option<PickOpt>(Actions.CHOOSE_IDENTITY).cards shouldBe ids(2)
            hit(board = board, sleuth = 13, hand = listOf(1)).act(TargetChoice(Actions.KILL, s(13))).state.outcome shouldBe
                Outcome(listOf(HITMAN), Reasons.SLEUTH_ELIMINATED)
        }

        test("HS-5: a target that was also the Sleuth's identity moves the list on before the Sleuth repicks") {
            val after = hit(sleuth = 13, target = 13).act(TargetChoice(Actions.KILL, s(13)))
            after.public shouldContainExactly listOf(
                Killed(HITMAN, s(13), fromHand = false, wasTarget = true, sleuthHit = true),
                TargetRevealed(s(23), emptyList(), 1),
            )
            after.pending!!.prompt shouldBe Prompts.NEW_IDENTITY
        }

        test("escape: the old identity is exonerated, a new one drawn in secret, and a list card added face-down") {
            val after = hit(deck = listOf(20, 21, 5)).act(SimpleChoice(Actions.ESCAPE))
            after.model.hitmanIdentity shouldBe s(20)
            after.model.board.tile(s(12))!!.exonerated shouldBe true
            after.model.hitList shouldBe ids(23, 22, 21)
            after.model.deck.cards shouldBe ids(5)
            after.public.first() shouldBe Escaped(HITMAN, exonerated = s(12))
            after.privateTo(HITMAN) shouldContainExactly listOf(YourIdentity(s(20)))
        }

        test("HS-3: a failed escape discards the card and adds nothing to the list") {
            val board = """
                 0  1  2  3  4
                 5  6  7  8  9
                10 11 12 13 14
                15 16 17 18 19
                20x 21 22 23 24
            """
            val after = hit(board = board).act(SimpleChoice(Actions.ESCAPE))
            after.model.hitmanIdentity shouldBe s(12)
            after.model.discard shouldBe ids(20)
            after.model.hitList shouldBe ids(23, 22)
            after.model.deck.cards shouldBe ids(21)
            after.public.first() shouldBe Escaped(HITMAN, discarded = s(20))
        }

        test("HS-4: a Hitman who escapes into the current target can't kill themselves and must move on") {
            val after = hit(target = 20).act(SimpleChoice(Actions.ESCAPE))
            after.model.hitmanIdentity shouldBe s(20)
            after.model.target shouldBe s(20)
            val hitmanTurn = after.state.act(SimpleChoice(Actions.EXONERATE)).state
                .act(PickChoice(Actions.EXONERATE_PLACE, listOf(s(1)))).state
            hitmanTurn.option<TargetOpt>(Actions.KILL).targets shouldNotContain s(20)
        }
    }

    context("the Sleuth's turn") {
        val sleuthTurn = hit(toMove = SLEUTH, sleuth = 6)

        test("offers shift, expose in N[Sleuth] (themselves included) and exonerate") {
            sleuthTurn.actions() shouldBe listOf(Actions.SHIFT, Actions.EXPOSE, Actions.EXONERATE)
            sleuthTurn.option<TargetOpt>(Actions.EXPOSE).targets shouldContainExactlyInAnyOrder ids(0, 1, 2, 5, 6, 7, 10, 11, 12)
        }

        test("exposing the Hitman wins") {
            val after = sleuthTurn.act(TargetChoice(Actions.EXPOSE, s(12)))
            after.state.outcome shouldBe Outcome(listOf(SLEUTH), Reasons.HITMAN_EXPOSED)
            after.public.first() shouldBe Exposed(SLEUTH, s(12), correct = true)
        }

        test("HS-1: a wrong expose sends the last face-down list card to the bottom of the deck") {
            val after = sleuthTurn.act(TargetChoice(Actions.EXPOSE, s(7)))
            after.model.hitList shouldBe ids(23)
            after.model.deck.cards shouldBe ids(20, 21, 22)
            after.public shouldContainExactly listOf(Exposed(SLEUTH, s(7), correct = false), ListCardReturned(1), TurnStarted(HITMAN, 4))
        }

        test("a wrong expose with no face-down cards left returns nothing") {
            val after = hit(toMove = SLEUTH, sleuth = 6, list = emptyList()).act(TargetChoice(Actions.EXPOSE, s(7)))
            after.public shouldContainExactly listOf(Exposed(SLEUTH, s(7), correct = false), TurnStarted(HITMAN, 4))
        }

        test("HS-1 switch: the Hitman sees the list and chooses which card goes back") {
            val visible = hit(toMove = SLEUTH, sleuth = 6, visible = true)
            HitList.project(visible, Viewer.Player(HITMAN)).hitList shouldBe ids(23, 22)
            HitList.project(visible, Viewer.Player(SLEUTH)).hitList.shouldBeNull()
            HitList.project(visible, Viewer.Spectator).hitList.shouldBeNull()
            val asked = visible.act(TargetChoice(Actions.EXPOSE, s(7)))
            asked.pending!!.let {
                it.actor shouldBe HITMAN
                it.kind shouldBe PendingKind.REACTION
                it.prompt shouldBe Prompts.RETURN_CARD
            }
            asked.state.option<PickOpt>(Actions.RETURN_CARD).cards shouldBe ids(23, 22)
            val after = asked.state.act(PickChoice(Actions.RETURN_CARD, listOf(s(23))))
            after.model.hitList shouldBe ids(22)
            after.model.deck.cards shouldBe ids(20, 21, 23)
            after.public shouldContainExactly listOf(ListCardReturned(1), TurnStarted(HITMAN, 4))
        }

        test("HS-1 switch: with one card left there is nothing to choose") {
            val after = hit(toMove = SLEUTH, sleuth = 6, list = listOf(23), visible = true).act(TargetChoice(Actions.EXPOSE, s(7)))
            after.model.hitList.shouldBeEmpty()
            after.pending!!.actor shouldBe HITMAN
        }

        test("without the switch nobody sees the face-down list") {
            HitList.project(sleuthTurn, Viewer.Player(HITMAN)).hitList.shouldBeNull()
            HitList.project(sleuthTurn, Viewer.Player(HITMAN)).listCount shouldBe 2
        }

        test("exonerate: draw a card, place one, and hear whether the Hitman is next to it") {
            val drawn = sleuthTurn.act(SimpleChoice(Actions.EXONERATE))
            drawn.model.secret(SLEUTH).hand shouldBe ids(1, 2, 20)
            drawn.public shouldContainExactly listOf(CardsDrawn(SLEUTH, 1))
            drawn.privateTo(SLEUTH) shouldContainExactly listOf(YouDrew(ids(20)))
            drawn.pending!!.prompt shouldBe Prompts.EXONERATE_PLACE
            drawn.state.option<PickOpt>(Actions.EXONERATE_PLACE).cards shouldBe ids(1, 2, 20)
            val placed = drawn.state.act(PickChoice(Actions.EXONERATE_PLACE, listOf(s(20))))
            placed.model.board.tile(s(20))!!.exonerated shouldBe true
            placed.model.secret(SLEUTH).hand shouldBe ids(1, 2)
            placed.public shouldContainExactly listOf(Exonerated(SLEUTH, s(20), placed = true, hitmanAdjacent = false), TurnStarted(HITMAN, 4))
            hit(toMove = SLEUTH, sleuth = 6, hand = listOf(7)).act(SimpleChoice(Actions.EXONERATE)).state
                .act(PickChoice(Actions.EXONERATE_PLACE, listOf(s(7)))).public.first() shouldBe
                Exonerated(SLEUTH, s(7), placed = true, hitmanAdjacent = true)
        }

        test("exonerate works with an empty deck while the hand has a card, and not otherwise") {
            val empty = hit(toMove = SLEUTH, sleuth = 6, deck = emptyList())
            val after = empty.act(SimpleChoice(Actions.EXONERATE))
            after.public.shouldBeEmpty()
            after.state.act(PickChoice(Actions.EXONERATE_PLACE, listOf(s(1)))).model.secret(SLEUTH).hand shouldBe ids(2)
            hit(toMove = SLEUTH, sleuth = 6, deck = emptyList(), hand = emptyList()).actions() shouldNotContain Actions.EXONERATE
            hit(toMove = SLEUTH, sleuth = 6, hand = emptyList()).actions() shouldContain Actions.EXONERATE
        }

        test("HS-7: a card of a dead suspect on the board is discarded and still asks (KI-2), unless the switch is off") {
            val board = """
                 0  1x 2  3  4
                 5  6  7  8  9
                10 11 12 13 14
                15 16 17 18 19
                20 21 22 23 24
            """
            val on = hit(board = board, toMove = SLEUTH, sleuth = 6, deck = emptyList()).act(SimpleChoice(Actions.EXONERATE))
                .state.act(PickChoice(Actions.EXONERATE_PLACE, listOf(s(1))))
            on.public.first() shouldBe Exonerated(SLEUTH, s(1), placed = false, hitmanAdjacent = false)
            on.model.discard shouldBe ids(1)
            val off = hit(board = board, toMove = SLEUTH, sleuth = 6, deck = emptyList(), interrogateDeadOnBoard = false)
                .act(SimpleChoice(Actions.EXONERATE)).state.act(PickChoice(Actions.EXONERATE_PLACE, listOf(s(1))))
            off.public.first() shouldBe Exonerated(SLEUTH, s(1), placed = false, hitmanAdjacent = null)
        }
    }

    context("shared moves and guards") {
        test("a shift moves the line and can't be undone right away") {
            val after = hit().act(ShiftChoice(Actions.SHIFT, row2, 1))
            after.public.first() shouldBe Shifted(HITMAN, row2, 1)
            after.model.lastShift shouldBe ShiftRecord(row2, 1, 5)
            after.state.option<ShiftOpt>(Actions.SHIFT).moves shouldNotContain ShiftMove(row2, -1)
        }

        test("collapse removes one body per line and may go again, or stop") {
            val board = """
                 0x 1  2  3  4
                 5  6x 7  8  9
                10 11 12 13x 14
                15 16 17x 18 19
                20 21 22 23 24x
            """
            val opening = hit(board = board, hand = emptyList(), target = 14, list = emptyList())
            val collapse = opening.act(CollapseChoice(Actions.COLLAPSE, CollapseDirection.COLUMNS, ids(0, 6, 17, 13, 24)))
            collapse.public.first() shouldBe Collapsed(HITMAN, CollapseDirection.COLUMNS, ids(0, 6, 17, 13, 24))
            collapse.model.board.rows shouldBe 4
            collapse.pending!!.prompt shouldBe Prompts.TURN
        }

        test("collapse removes an exoneration card with its suspect (KI-8), and can continue") {
            val board = """
                 0x+ 1x
                 2x  3x
            """
            val opening = hit(board = board, hitman = 0, sleuth = 3, hand = emptyList(), target = null, list = emptyList())
            val first = opening.act(CollapseChoice(Actions.COLLAPSE, CollapseDirection.ROWS, ids(0, 3)))
            first.model.outOfPlay shouldBe ids(0)
            first.pending!!.prompt shouldBe Prompts.COLLAPSE_MORE
            first.state.actions() shouldBe listOf(Actions.COLLAPSE, Actions.STOP_COLLAPSING)
            first.state.act(SimpleChoice(Actions.STOP_COLLAPSING)).public shouldContainExactly listOf(TurnStarted(SLEUTH, 4))
        }

        test("nobody else may answer, and a nudge names who is deciding") {
            hit().rejection(SimpleChoice(Actions.ESCAPE), seat = SLEUTH) shouldBe Rejection.NOT_YOUR_DECISION
            hit().rejection(TargetChoice(Actions.KILL, s(0))) shouldBe Rejection.ILLEGAL_INPUT
            HitList.onTimer(hit()) shouldBe Nudged(HITMAN)
            HitList.legalActions(hit(), Viewer.Spectator).shouldBeEmpty()
            HitList.legalActions(hit(), Viewer.Player(SLEUTH)).shouldBeEmpty()
        }
    }
})
