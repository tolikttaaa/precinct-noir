package dev.ttaaa.precinctnoir.engine.modes.masterthief

import dev.ttaaa.precinctnoir.engine.core.api.Rejection
import dev.ttaaa.precinctnoir.engine.core.board.Axis
import dev.ttaaa.precinctnoir.engine.core.board.Line
import dev.ttaaa.precinctnoir.engine.core.board.ShiftMove
import dev.ttaaa.precinctnoir.engine.core.board.ShiftRecord
import dev.ttaaa.precinctnoir.engine.core.board.TokenKind
import dev.ttaaa.precinctnoir.engine.core.flow.Outcome
import dev.ttaaa.precinctnoir.engine.core.flow.PendingKind
import dev.ttaaa.precinctnoir.engine.core.ids.Roster
import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.ids.SuspectId
import dev.ttaaa.precinctnoir.engine.core.legal.PickChoice
import dev.ttaaa.precinctnoir.engine.core.legal.PickOpt
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftChoice
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftOpt
import dev.ttaaa.precinctnoir.engine.core.legal.SimpleChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetOpt
import dev.ttaaa.precinctnoir.engine.core.rng.Rng
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglar.Actions
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglar.Prompts
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglar.Reasons
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Accused
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.CardsDrawn
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Disguised
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Dismissed
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.GameOver
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.GameStarted
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Grabbed
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.IdentityChosen
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Nudged
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.OfficersPosted
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Shifted
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.Stole
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.SwornIn
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.TurnStarted
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.YouDrew
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.YourIdentity
import dev.ttaaa.precinctnoir.engine.modes.masterthief.CatBurglarEvent.YourOfficer
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldBeEmpty
import io.kotest.matchers.collections.shouldContainExactly
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.collections.shouldNotContain
import io.kotest.matchers.nulls.shouldBeNull
import io.kotest.matchers.shouldBe
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

private val noConfig = JsonObject(emptyMap())
private val row2 = Line(Axis.ROW, 2)

private fun config(vararg pairs: Pair<String, Any>): JsonObject = buildJsonObject {
    pairs.forEach { (key, value) ->
        when (value) {
            is Boolean -> put(key, JsonPrimitive(value))
            is Int -> put(key, JsonPrimitive(value))
            is JsonObject -> put(key, value)
        }
    }
}

private fun firstGame(thief: Int, stolen: Int) = buildJsonObject {
    put("thief", JsonPrimitive(thief))
    put("stolen", JsonPrimitive(stolen))
}

class CatBurglarRulesTest : FunSpec({

    context("setup") {
        test("treasure on all 25, two uniformed officers posted, and the Thief picks from three cards") {
            val start = CatBurglar.setup(2, config("thiefSeat" to 0), seed = 42)
            val m = start.state.model
            (m.board.rows to m.board.cols) shouldBe (5 to 5)
            m.board.tokenCount(TokenKind.TREASURE) shouldBe 25
            m.stolen shouldBe 0
            m.uniformed.size shouldBe 2
            m.plainclothes!! shouldNotBeIn m.uniformed
            m.thiefIdentity.shouldBeNull()
            m.secret(THIEF).hand.size shouldBe 3
            m.deck.size shouldBe 25 - 3 - 3
            (m.deck.cards + m.uniformed + m.plainclothes!! + m.secret(THIEF).hand).toSet() shouldBe m.board.suspects.toSet()
            start.state.agenda.pending!!.let {
                it.actor shouldBe THIEF
                it.kind shouldBe PendingKind.SETUP
                it.prompt shouldBe Prompts.CHOOSE_IDENTITY
            }
            start.events.map { it.event } shouldContainExactly listOf(
                GameStarted(THIEF, CHIEF),
                OfficersPosted(CHIEF, m.uniformed),
                YourOfficer(m.plainclothes!!),
                CardsDrawn(THIEF, 3),
                YouDrew(m.secret(THIEF).hand),
            )
        }

        test("MT-1: the first card drawn is the plainclothes officer, the next two are uniformed") {
            val start = CatBurglar.setup(2, config("thiefSeat" to 1), seed = 7).state.model
            // Replays the deal: the roster shuffle picks the city, then the deck is shuffled.
            val rng = Rng.seeded(7)
            val suspects = rng.shuffled((0..<Roster.SIZE).map(::SuspectId)).take(25)
            val deck = rng.shuffled(suspects)
            start.plainclothes shouldBe deck[0]
            start.uniformed shouldContainExactlyInAnyOrder deck.subList(1, 3)
            start.secret(Seat(1)).hand shouldBe deck.subList(3, 6)
        }

        test("chiefChoosesOfficers: the Chief draws three and picks the plainclothes officer; the others put on uniforms") {
            val start = CatBurglar.setup(2, config("chiefChoosesOfficers" to true, "thiefSeat" to 0), seed = 3)
            val drawn = start.state.model.secret(CHIEF).hand
            drawn.size shouldBe 3
            start.state.model.uniformed.shouldBeEmpty()
            start.state.agenda.pending!!.let {
                it.actor shouldBe CHIEF
                it.kind shouldBe PendingKind.SETUP
                it.prompt shouldBe Prompts.CHOOSE_OFFICER
            }
            start.state.option<PickOpt>(Actions.CHOOSE_OFFICER).cards shouldBe drawn
            val picked = start.state.act(PickChoice(Actions.CHOOSE_OFFICER, listOf(drawn[2])))
            picked.model.plainclothes shouldBe drawn[2]
            picked.model.secret(CHIEF).hand.shouldBeEmpty()
            picked.model.uniformed shouldContainExactlyInAnyOrder drawn.take(2)
            picked.public.take(2) shouldBe listOf(OfficersPosted(CHIEF, drawn.take(2)), CardsDrawn(THIEF, 3))
            picked.privateTo(CHIEF) shouldBe listOf(YourOfficer(drawn[2]))
            picked.pending!!.let {
                it.actor shouldBe THIEF
                it.prompt shouldBe Prompts.CHOOSE_IDENTITY
            }
        }

        test("the Thief's pick starts the game on the Thief's first turn") {
            val start = CatBurglar.setup(2, config("thiefSeat" to 0), seed = 42).state
            val cards = start.model.secret(THIEF).hand
            val picked = start.act(PickChoice(Actions.CHOOSE_IDENTITY, listOf(cards[1])))
            picked.model.thiefIdentity shouldBe cards[1]
            picked.model.secret(THIEF).hand shouldBe listOf(cards[0], cards[2])
            picked.public shouldBe listOf(IdentityChosen(THIEF), TurnStarted(THIEF, 1))
            picked.privateTo(THIEF) shouldBe listOf(YourIdentity(cards[1]))
            picked.pending!!.let {
                it.actor shouldBe THIEF
                it.kind shouldBe PendingKind.TURN
            }
        }

        test("roles are random, or set by the server; a bad seat is refused") {
            (1L..20L).map { CatBurglar.setup(2, noConfig, it).state.model.thief }.toSet() shouldBe setOf(Seat(0), Seat(1))
            CatBurglar.setup(2, config("thiefSeat" to 1), 1).state.model.thief shouldBe Seat(1)
            shouldThrow<IllegalArgumentException> { CatBurglar.setup(2, config("thiefSeat" to 2), 1) }
            shouldThrow<IllegalArgumentException> { CatBurglar.setup(3, noConfig, 1) }
        }

        test("the second game of a match swaps roles from the first; with the switch off the first game is forgotten") {
            val second = CatBurglar.setup(2, config("matchPlay" to true, "firstGame" to firstGame(1, 9)), 1).state.model
            second.thief shouldBe Seat(0)
            second.firstGame shouldBe FirstGame(1, 9)
            val off = CatBurglar.setup(2, config("firstGame" to firstGame(1, 9), "thiefSeat" to 1), 1).state.model
            off.thief shouldBe Seat(1)
            off.firstGame.shouldBeNull()
            shouldThrow<IllegalArgumentException> {
                CatBurglar.setup(2, config("matchPlay" to true, "firstGame" to firstGame(1, 26)), 1)
            }
            shouldThrow<IllegalArgumentException> {
                CatBurglar.setup(2, config("matchPlay" to true, "firstGame" to firstGame(2, 3)), 1)
            }
        }
    }

    context("the Thief") {
        test("may shift, steal from N[active] and disguise") {
            val turn = cat()
            turn.actions() shouldBe listOf(Actions.SHIFT, Actions.STEAL, Actions.DISGUISE)
            turn.option<TargetOpt>(Actions.STEAL).targets shouldBe ids(6, 7, 8, 11, 12, 13, 16, 17, 18)
            turn.option<PickOpt>(Actions.DISGUISE).cards shouldBe ids(12, 6, 18)
            turn.option<ShiftOpt>(Actions.SHIFT).moves.size shouldBe 20
        }

        test("steal takes the treasure, counts it and ends the turn") {
            val stole = cat(lastShift = ShiftRecord(row2, 1, 5)).act(TargetChoice(Actions.STEAL, s(13)))
            stole.model.board.tile(s(13))!!.has(TokenKind.TREASURE) shouldBe false
            stole.model.stolen shouldBe 1
            stole.model.lastShift.shouldBeNull()
            stole.public shouldBe listOf(Stole(THIEF, s(13), 1), TurnStarted(CHIEF, 4))
            stole.pending!!.actor shouldBe CHIEF
        }

        test("only suspects that still hold treasure can be robbed; with none around there is no Steal") {
            cat(board = cityWithTreasureOn(13, 24)).option<TargetOpt>(Actions.STEAL).targets shouldBe ids(13)
            cat(board = cityWithTreasureOn(24)).actions() shouldNotContain Actions.STEAL
            cat(board = cityWithTreasureOn(24)).rejection(TargetChoice(Actions.STEAL, s(12))) shouldBe Rejection.ILLEGAL_INPUT
        }

        test("the 25th treasure wins") {
            val won = cat(board = cityWithTreasureOn(12)).act(TargetChoice(Actions.STEAL, s(12)))
            val outcome = Outcome(listOf(THIEF), Reasons.ALL_STOLEN)
            won.state.outcome shouldBe outcome
            won.pending.shouldBeNull()
            won.public.last() shouldBe GameOver(outcome, outcome, CatBurglar.project(won.state, Viewer.Spectator).reveal!!)
        }

        test("a quick disguise sets any card active; it looks the same to everyone, even re-picking the same card") {
            val changed = cat().act(PickChoice(Actions.DISGUISE, listOf(s(6))))
            changed.model.thiefIdentity shouldBe s(6)
            changed.model.secret(THIEF).hand shouldBe ids(12, 18)
            val same = cat().act(PickChoice(Actions.DISGUISE, listOf(s(12))))
            same.model.thiefIdentity shouldBe s(12)
            same.model.secret(THIEF).hand shouldBe ids(6, 18)
            changed.public shouldBe same.public
            changed.public shouldBe listOf(Disguised(THIEF), TurnStarted(CHIEF, 4))
            changed.privateTo(THIEF) shouldBe listOf(YourIdentity(s(6)))
            changed.privateTo(CHIEF).shouldBeEmpty()
        }

        test("a shift slides a line, and the next player may not undo it at once") {
            val shifted = cat().act(ShiftChoice(Actions.SHIFT, row2, 1))
            shifted.model.board.inLine(row2) shouldBe ids(14, 10, 11, 12, 13)
            shifted.public.first() shouldBe Shifted(THIEF, row2, 1)
            shifted.state.option<ShiftOpt>(Actions.SHIFT).moves shouldNotContain ShiftMove(row2, -1)
            shifted.state.rejection(ShiftChoice(Actions.SHIFT, row2, -1)) shouldBe Rejection.ILLEGAL_INPUT
        }
    }

    context("the Chief") {
        val chiefTurn = cat(toMove = CHIEF)

        test("may shift, accuse near any officer and swear in while the deck lasts") {
            chiefTurn.actions() shouldBe listOf(Actions.SHIFT, Actions.ACCUSE, Actions.SWEAR_IN)
            // N[2] (plainclothes), N[0] and N[24] (uniformed), including the officers themselves.
            chiefTurn.option<TargetOpt>(Actions.ACCUSE).targets shouldBe ids(0, 1, 2, 3, 5, 6, 7, 8, 18, 19, 23, 24)
            cat(toMove = CHIEF, deck = emptyList()).actions() shouldNotContain Actions.SWEAR_IN
        }

        test("accusing the active identity wins, without saying which officer made the arrest") {
            val caught = cat(thief = 7, hand = listOf(6, 18), toMove = CHIEF).act(TargetChoice(Actions.ACCUSE, s(7)))
            val outcome = Outcome(listOf(CHIEF), Reasons.THIEF_CAUGHT)
            caught.state.outcome shouldBe outcome
            caught.public.first() shouldBe Accused(CHIEF, s(7), correct = true)
        }

        test("MT-2, MT-4: a card in the Thief's hand is safe, and a miss just passes the turn") {
            val miss = chiefTurn.copy(model = chiefTurn.model.copy(lastShift = ShiftRecord(row2, 1, 5)))
                .act(TargetChoice(Actions.ACCUSE, s(6)))
            miss.state.outcome.shouldBeNull()
            miss.model.lastShift.shouldBeNull()
            miss.public shouldBe listOf(Accused(CHIEF, s(6), correct = false), TurnStarted(THIEF, 4))
        }

        test("swear in: the top card puts on a uniform, the Chief dismisses one, then the Thief grabs any treasure") {
            val sworn = chiefTurn.act(SimpleChoice(Actions.SWEAR_IN))
            sworn.model.uniformed shouldBe ids(0, 20, 24)
            sworn.model.deck.cards shouldBe ids(21)
            sworn.public shouldBe listOf(SwornIn(CHIEF, s(20)))
            sworn.pending!!.let {
                it.actor shouldBe CHIEF
                it.kind shouldBe PendingKind.SUBSTEP
                it.prompt shouldBe Prompts.DISMISS
            }
            sworn.state.option<PickOpt>(Actions.DISMISS).cards shouldBe ids(0, 20, 24)

            val dismissed = sworn.state.act(PickChoice(Actions.DISMISS, listOf(s(0))))
            dismissed.model.uniformed shouldBe ids(20, 24)
            dismissed.model.discard shouldBe ids(0)
            dismissed.public shouldBe listOf(Dismissed(CHIEF, s(0)))
            dismissed.pending!!.let {
                it.actor shouldBe THIEF
                it.kind shouldBe PendingKind.FORCED
                it.prompt shouldBe Prompts.FREE_GRAB
            }
            dismissed.state.option<TargetOpt>(Actions.GRAB).targets.size shouldBe 25
            dismissed.state.actions() shouldBe listOf(Actions.GRAB)

            val grabbed = dismissed.state.act(TargetChoice(Actions.GRAB, s(4)))
            grabbed.model.board.tile(s(4))!!.has(TokenKind.TREASURE) shouldBe false
            grabbed.public shouldBe listOf(Grabbed(THIEF, s(4), 1), TurnStarted(THIEF, 4))
            grabbed.pending!!.let {
                it.actor shouldBe THIEF
                it.kind shouldBe PendingKind.TURN
            }
        }

        test("the new officer may be the one dismissed") {
            val sworn = chiefTurn.act(SimpleChoice(Actions.SWEAR_IN)).state.act(PickChoice(Actions.DISMISS, listOf(s(20))))
            sworn.model.uniformed shouldBe ids(0, 24)
            sworn.model.discard shouldBe ids(20)
        }

        test("MT-3: the free grab is not a turn and doesn't bring back the forgotten shift") {
            // The Thief shifted row 2; the Chief swears in, which is the Chief's action and forgets that shift.
            val before = cat(toMove = CHIEF, lastShift = ShiftRecord(row2, 1, 5), turn = 6)
            val sworn = before.act(SimpleChoice(Actions.SWEAR_IN))
            sworn.model.lastShift.shouldBeNull()
            val grabbed = sworn.state.act(PickChoice(Actions.DISMISS, listOf(s(20)))).state.act(TargetChoice(Actions.GRAB, s(9)))
            grabbed.model.lastShift.shouldBeNull()
            grabbed.model.turn shouldBe 7
            grabbed.state.option<ShiftOpt>(Actions.SHIFT).moves.size shouldBe 20
            grabbed.public.filterIsInstance<TurnStarted>() shouldBe listOf(TurnStarted(THIEF, 7))
        }

        test("a free grab of the last treasure wins for the Thief") {
            val grab = cat(board = cityWithTreasureOn(4), toMove = THIEF, kind = PendingKind.FORCED, prompt = Prompts.FREE_GRAB)
            grab.option<TargetOpt>(Actions.GRAB).targets shouldBe ids(4)
            grab.act(TargetChoice(Actions.GRAB, s(4))).state.outcome shouldBe Outcome(listOf(THIEF), Reasons.ALL_STOLEN)
        }

        test("only the actor has a menu, and an old decision is stale") {
            chiefTurn.options(THIEF).shouldBeEmpty()
            CatBurglar.legalActions(chiefTurn, Viewer.Spectator).shouldBeEmpty()
            chiefTurn.rejection(SimpleChoice(Actions.SWEAR_IN), seat = THIEF) shouldBe Rejection.NOT_YOUR_DECISION
            chiefTurn.attempt(SimpleChoice(Actions.SWEAR_IN), decisionId = 4) shouldBe
                dev.ttaaa.precinctnoir.engine.core.api.ApplyResult.Rejected(Rejection.STALE_DECISION)
        }
    }

    context("match play") {
        val match = CatBurglarConfig(matchPlay = true)

        test("without match play the game is the whole story") {
            val won = cat(board = cityWithTreasureOn(12)).act(TargetChoice(Actions.STEAL, s(12)))
            (won.public.last() as GameOver).hauls.shouldBeNull()
            CatBurglar.project(won.state, Viewer.Spectator).game.shouldBeNull()
            CatBurglar.rematchConfig(won.state) shouldBe config("thiefSeat" to 1)
        }

        test("the first game counts the Thief's haul and carries it to the second, with roles swapped") {
            val caught = cat(board = cityWithTreasureOn(1, 2, 3, 12), thief = 7, toMove = CHIEF, config = match)
                .act(TargetChoice(Actions.ACCUSE, s(7)))
            val outcome = Outcome(listOf(CHIEF), Reasons.THIEF_CAUGHT)
            caught.state.outcome shouldBe outcome
            (caught.public.last() as GameOver).let {
                it.outcome shouldBe outcome
                it.game shouldBe outcome
                it.hauls shouldBe listOf(21, 0)
            }
            CatBurglar.project(caught.state, Viewer.Spectator).game shouldBe 1
            val next = CatBurglar.rematchConfig(caught.state)
            next["thiefSeat"]!!.jsonPrimitive.content shouldBe "1"
            next["firstGame"]!!.jsonObject shouldBe firstGame(0, 21)
        }

        test("MT-5: the second game ends the match; whoever stole more wins, and equal hauls are a draw") {
            fun secondGame(stolenNow: Int, firstHaul: Int): GameOver {
                val left = (0..24).drop(stolenNow).toIntArray()
                // The Chief accuses the Thief at 7 after stolenNow treasures.
                val state = cat(board = cityWithTreasureOn(*left), thief = 7, toMove = CHIEF, config = match, firstGame = FirstGame(1, firstHaul))
                return state.act(TargetChoice(Actions.ACCUSE, s(7))).public.last() as GameOver
            }
            val caught = Outcome(listOf(CHIEF), Reasons.THIEF_CAUGHT)
            secondGame(stolenNow = 10, firstHaul = 6).let {
                it.game shouldBe caught
                it.hauls shouldBe listOf(10, 6)
                it.outcome shouldBe Outcome(listOf(THIEF), Reasons.MATCH_WON)
            }
            secondGame(stolenNow = 4, firstHaul = 6).outcome shouldBe Outcome(listOf(CHIEF), Reasons.MATCH_WON)
            secondGame(stolenNow = 6, firstHaul = 6).outcome shouldBe Outcome(emptyList(), Reasons.MATCH_DRAWN)
        }

        test("after the second game, Play again starts a new match") {
            val state = cat(board = cityWithTreasureOn(12), config = match, firstGame = FirstGame(1, 3))
            CatBurglar.project(state, Viewer.Spectator).let {
                it.game shouldBe 2
                it.firstGame shouldBe FirstGame(1, 3)
                it.matchPlay shouldBe true
            }
            val won = state.act(TargetChoice(Actions.STEAL, s(12)))
            won.state.outcome shouldBe Outcome(listOf(THIEF), Reasons.MATCH_WON)
            CatBurglar.rematchConfig(won.state) shouldBe config("thiefSeat" to 1)
        }

        test("a match game says so when it starts") {
            val start = CatBurglar.setup(2, config("matchPlay" to true, "thiefSeat" to 0), 5)
            start.events.first().event shouldBe GameStarted(THIEF, CHIEF, game = 1)
        }
    }

    context("views and timers") {
        test("everyone sees the haul, the officers and the deck size; only you see your cards") {
            val state = cat(board = cityWithTreasureOn(*(3..24).toList().toIntArray()))
            val tv = CatBurglar.project(state, Viewer.Spectator)
            tv.stolen shouldBe 3
            tv.treasureTotal shouldBe 25
            tv.deckCount shouldBe 2
            tv.board.tiles.filter { it.officer != null }.map { it.id } shouldBe ids(0, 24)
            tv.me.shouldBeNull()
            tv.reveal.shouldBeNull()
            tv.xray.shouldBeNull()
            tv.seats.map { it.handCount } shouldBe listOf(2, 0)
            CatBurglar.project(state, Viewer.Player(THIEF)).me shouldBe CatMeView(THIEF, CatRole.THIEF, s(12), ids(6, 18))
            CatBurglar.project(state, Viewer.Player(CHIEF)).me shouldBe CatMeView(CHIEF, CatRole.CHIEF, s(2), emptyList())
        }

        test("the turn timer only nudges") {
            CatBurglar.onTimer(cat(toMove = CHIEF)) shouldBe Nudged(CHIEF)
            val over = cat(board = cityWithTreasureOn(12)).act(TargetChoice(Actions.STEAL, s(12))).state
            CatBurglar.onTimer(over).shouldBeNull()
        }
    }
})

private infix fun SuspectId.shouldNotBeIn(others: List<SuspectId>) {
    (this in others) shouldBe false
}
