package dev.ttaaa.precinctnoir.engine.modes.spygames

import dev.ttaaa.precinctnoir.engine.core.api.Rejection
import dev.ttaaa.precinctnoir.engine.core.board.Axis
import dev.ttaaa.precinctnoir.engine.core.board.CollapseDirection
import dev.ttaaa.precinctnoir.engine.core.board.Line
import dev.ttaaa.precinctnoir.engine.core.board.ShiftMove
import dev.ttaaa.precinctnoir.engine.core.board.ShiftRecord
import dev.ttaaa.precinctnoir.engine.core.events.Audience
import dev.ttaaa.precinctnoir.engine.core.flow.Outcome
import dev.ttaaa.precinctnoir.engine.core.flow.PendingKind
import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.legal.CollapseChoice
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftChoice
import dev.ttaaa.precinctnoir.engine.core.legal.ShiftOpt
import dev.ttaaa.precinctnoir.engine.core.legal.SimpleChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetOpt
import dev.ttaaa.precinctnoir.engine.core.view.Viewer
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRing.Actions
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRing.Prompts
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRing.Reasons
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Caught
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Collapsed
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.GameOver
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.GameStarted
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Interrogated
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Nobody
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Nudged
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.PartnerIdentity
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Shifted
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.TurnStarted
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.YourIdentity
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

private val noConfig = JsonObject(emptyMap())

/** Table sizes the rules support, with the variants they need. */
private val tables = listOf(
    3 to noConfig, 4 to noConfig, 5 to noConfig, 6 to noConfig, 8 to noConfig, 9 to noConfig,
    7 to config("sevenPlayers" to true),
    6 to config("forceFreeForAll" to true), 8 to config("forceFreeForAll" to true), 9 to config("forceFreeForAll" to true),
)

class SpyRingRulesTest : FunSpec({

    context("setup") {
        test("city size, agencies and trophy goal follow the table size") {
            data class Expect(val city: Int, val agency: Int, val goal: Int)
            val expected = mapOf(
                3 to Expect(5, 1, 4), 4 to Expect(5, 1, 3), 5 to Expect(6, 1, 3), 6 to Expect(6, 2, 3),
                7 to Expect(7, 1, 3), 8 to Expect(7, 2, 3), 9 to Expect(7, 3, 4),
            )
            for ((players, cfg) in tables) {
                val m = SpyRing.setup(players, cfg, seed = players.toLong()).state.model
                val e = expected.getValue(players).let { if (cfg.containsKey("forceFreeForAll")) it.copy(agency = 1, goal = 3) else it }
                (m.board.rows to m.board.cols) shouldBe (e.city to e.city)
                m.sides.map { it.seats.size }.toSet() shouldBe setOf(e.agency)
                m.sides.size shouldBe players / e.agency
                m.trophiesToWin shouldBe e.goal
                m.teamPlay shouldBe (e.agency > 1)
                // Every spy holds a distinct living suspect; the deck holds the rest of the city.
                m.identities.toSet().size shouldBe players
                (m.identities + m.deck.cards).toSet() shouldBe m.board.suspects.toSet()
                m.deck.size shouldBe e.city * e.city - players
            }
        }

        test("the deck can never run dry: even the longest game needs fewer cards than the deck holds") {
            for ((players, cfg) in tables) {
                val m = SpyRing.setup(players, cfg, seed = 1).state.model
                // Every side one trophy short, then the winning catch: each catch redraws one card.
                val longest = m.sides.size * (m.trophiesToWin - 1) + 1
                (longest <= m.deck.size) shouldBe true
            }
        }

        test("agencies interleave in the turn order, and a random spy starts") {
            val start = SpyRing.setup(9, noConfig, seed = 4).state
            val m = start.model
            m.order shouldBe (0..2).flatMap { i -> m.sides.map { it.seats[i] } }
            m.order.windowed(2).all { (a, b) -> m.sideOf(a) != m.sideOf(b) } shouldBe true
            start.agenda.pending!!.actor shouldBe m.order[m.current]
            (1L..30L).map { SpyRing.setup(4, noConfig, it).state.model.current }.toSet().size shouldBe 4
        }

        test("free-for-all plays in seat order") {
            SpyRing.setup(5, noConfig, seed = 2).state.model.order shouldBe seats(0, 1, 2, 3, 4)
        }

        test("announces the sides publicly and each identity privately, then starts the first turn") {
            val start = SpyRing.setup(4, noConfig, seed = 11)
            val m = start.state.model
            start.events.map { it.event } shouldContainExactly listOf(GameStarted(m.sides.map { it.seats }, m.order, 3)) +
                m.seats.map { YourIdentity(m.identity(it)) } + TurnStarted(m.order[m.current], 1)
            start.events.drop(1).take(4).map { it.audience } shouldBe m.seats.map { Audience.ToPlayer(it) }
            start.state.agenda.pending!!.let {
                it.kind shouldBe PendingKind.TURN
                it.prompt shouldBe Prompts.TURN
            }
        }

        test("the room's team seed deals the same agencies whatever the game seed; without one they vary") {
            val seeded = config("teamSeed" to 12345L)
            val dealt = (1L..10L).map { SpyRing.setup(8, seeded, it).state.model.sides.map { s -> s.seats } }
            dealt.toSet().size shouldBe 1
            (1L..10L).map { SpyRing.setup(8, noConfig, it).state.model.sides.map { s -> s.seats } }.toSet().size shouldNotBe 1
            (1L..10L).map { SpyRing.setup(8, config("teamSeed" to it), 1).state.model.sides.map { s -> s.seats } }.toSet().size shouldNotBe 1
            SpyRing.tableConfig(77) shouldBe config("teamSeed" to 77L)
        }

        test("SP-1: seven spies need the sevenPlayers variant; 2 and 10 are never allowed") {
            SpyRing.allowsPlayers(7, noConfig) shouldBe false
            SpyRing.allowsPlayers(7, config("sevenPlayers" to true)) shouldBe true
            SpyRing.allowsPlayers(2, noConfig) shouldBe false
            SpyRing.allowsPlayers(10, config("sevenPlayers" to true)) shouldBe false
            (3..9).filter { SpyRing.allowsPlayers(it, noConfig) } shouldBe listOf(3, 4, 5, 6, 8, 9)
            shouldThrow<IllegalArgumentException> { SpyRing.setup(7, noConfig, 1) }
            shouldThrow<IllegalArgumentException> { SpyRing.setup(4, config("teamSeed" to true), 1) }
        }

        test("SP-6: forceFreeForAll gives every spy their own side and a goal of 3") {
            val m = SpyRing.setup(9, config("forceFreeForAll" to true), 3).state.model
            m.sides.map { it.seats } shouldBe m.seats.map { listOf(it) }
            m.trophiesToWin shouldBe 3
            m.order shouldBe m.seats
        }

        test("teamsShareIdentities tells each spy their partners' identities at the start") {
            val start = SpyRing.setup(6, config("teamsShareIdentities" to true), 5)
            val m = start.state.model
            for (seat in m.seats) {
                val partner = m.partners(seat).single()
                start.events.filter { it.audience == Audience.ToPlayer(seat) }.map { it.event } shouldContainExactlyInAnyOrder
                    listOf(YourIdentity(m.identity(seat)), PartnerIdentity(partner, m.identity(partner)))
            }
            SpyRing.setup(6, noConfig, 5).events.none { it.event is PartnerIdentity } shouldBe true
        }
    }

    context("menus") {
        test("a turn offers shift, catch (living neighbours) and interrogate (N[me], the dead too)") {
            val board = CITY.replace(" 7 ", " 7x ")
            val state = spies(identities = listOf(12, 0, 24), board = board)
            state.actions() shouldBe listOf(Actions.SHIFT, Actions.CATCH, Actions.INTERROGATE)
            state.option<TargetOpt>(Actions.CATCH).targets shouldBe ids(6, 8, 11, 13, 16, 17, 18)
            state.option<TargetOpt>(Actions.INTERROGATE).targets shouldBe ids(6, 7, 8, 11, 12, 13, 16, 17, 18)
            state.option<ShiftOpt>(Actions.SHIFT).moves.size shouldBe 20
        }

        test("SP-2: partner tiles stay in the catch menu, even when the agency shares identities") {
            val state = spies(identities = listOf(12, 0, 13, 24), sides = listOf(listOf(0, 2), listOf(1, 3)), teamsShareIdentities = true)
            state.option<TargetOpt>(Actions.CATCH).targets shouldContain s(13)
        }

        test("SP-3: you can't catch yourself") {
            val state = spies(identities = listOf(12, 0, 24))
            state.option<TargetOpt>(Actions.CATCH).targets shouldNotContain s(12)
            state.rejection(TargetChoice(Actions.CATCH, s(12))) shouldBe Rejection.ILLEGAL_INPUT
            state.rejection(TargetChoice(Actions.CATCH, s(14))) shouldBe Rejection.ILLEGAL_INPUT
        }

        test("catch disappears when no living suspect is next to you") {
            val board = """
                 0  1x  2
                 5x 6x  7
                10 11  12
                """
            spies(identities = listOf(0, 12, 7), board = board).actions() shouldBe listOf(Actions.SHIFT, Actions.INTERROGATE)
        }

        test("no instant undo of the previous shift") {
            val row = Line(Axis.ROW, 2)
            val state = spies(identities = listOf(12, 0, 24), lastShift = ShiftRecord(row, 1, 5))
            state.option<ShiftOpt>(Actions.SHIFT).moves shouldNotContain ShiftMove(row, -1)
            state.rejection(ShiftChoice(Actions.SHIFT, row, -1)) shouldBe Rejection.ILLEGAL_INPUT
        }

        test("only the spy whose turn it is gets a menu; the shared screen never does") {
            val state = spies(identities = listOf(12, 0, 24), toMove = 1)
            state.options(Seat(0)).shouldBeEmpty()
            state.options(Seat(1)).isNotEmpty() shouldBe true
            SpyRing.legalActions(state, Viewer.Spectator).shouldBeEmpty()
            state.rejection(SimpleChoice(Actions.STOP_COLLAPSING), seat = Seat(0)) shouldBe Rejection.NOT_YOUR_DECISION
        }
    }

    context("shift and collapse") {
        test("a shift moves the line, is announced, and passes the turn") {
            val row = Line(Axis.ROW, 0)
            val r = spies(identities = listOf(12, 0, 24)).act(ShiftChoice(Actions.SHIFT, row, 1))
            r.model.board.inLine(row) shouldBe ids(4, 0, 1, 2, 3)
            r.model.lastShift shouldBe ShiftRecord(row, 1, 5)
            r.public shouldContainExactly listOf(Shifted(Seat(0), row, 1), TurnStarted(Seat(1), 5))
            r.state.agenda.pending!!.actor shouldBe Seat(1)
        }

        test("a collapse can repeat while the smaller city still qualifies, or stop") {
            val board = """
                 0x  1x  2x
                 3x  4x  5x
                 6   7   8
                """
            val start = spies(identities = listOf(6, 7, 8), board = board, lastShift = ShiftRecord(Line(Axis.ROW, 2), 1, 3))
            val first = start.act(CollapseChoice(Actions.COLLAPSE, CollapseDirection.COLUMNS, ids(0, 1, 2)))
            first.public shouldContainExactly listOf(Collapsed(Seat(0), CollapseDirection.COLUMNS, ids(0, 1, 2)))
            first.model.board.rows shouldBe 2
            first.model.lastShift.shouldBeNull()
            first.state.agenda.pending!!.let {
                it.prompt shouldBe Prompts.COLLAPSE_MORE
                it.kind shouldBe PendingKind.SUBSTEP
                it.actor shouldBe Seat(0)
            }
            first.state.actions() shouldBe listOf(Actions.COLLAPSE, Actions.STOP_COLLAPSING)
            first.state.act(SimpleChoice(Actions.STOP_COLLAPSING)).state.agenda.pending!!.actor shouldBe Seat(1)
        }

        test("a collapse that leaves nothing more to collapse ends the turn") {
            val board = """
                 0x  1   2
                 3   4x  5
                 6   7   8x
                """
            val r = spies(identities = listOf(1, 3, 7), board = board)
                .act(CollapseChoice(Actions.COLLAPSE, CollapseDirection.ROWS, ids(0, 4, 8)))
            r.model.board.cols shouldBe 2
            r.state.agenda.pending!!.actor shouldBe Seat(1)
        }
    }

    context("catch") {
        test("a rival there: the suspect dies, becomes a trophy, and the caught spy secretly redraws") {
            val start = spies(identities = listOf(12, 13, 24), deck = listOf(3, 4), lastShift = ShiftRecord(Line(Axis.ROW, 0), 1, 5))
            val r = start.act(TargetChoice(Actions.CATCH, s(13)))
            r.model.board.isAlive(s(13)) shouldBe false
            r.model.sides[0].trophies shouldBe ids(13)
            r.model.identity(Seat(1)) shouldBe s(3)
            r.model.deck.cards shouldBe ids(4)
            r.model.lastShift.shouldBeNull()
            r.public shouldContainExactly listOf(Caught(Seat(0), s(13), Seat(1), trophies = 1), TurnStarted(Seat(1), 5))
            r.privateTo(1) shouldBe listOf(YourIdentity(s(3)))
            r.privateTo(0).shouldBeEmpty()
        }

        test("the redraw passes over cards of suspects that are no longer alive, face-up") {
            val board = CITY.replace(" 3 ", " 3x ")
            val r = spies(identities = listOf(12, 13, 24), board = board, deck = listOf(3, 9, 4))
                .act(TargetChoice(Actions.CATCH, s(13)))
            r.model.identity(Seat(1)) shouldBe s(9)
            r.model.discard shouldBe ids(3)
            r.public.first() shouldBe Caught(Seat(0), s(13), Seat(1), trophies = 1, passedOver = ids(3))
        }

        test("nobody there: everyone hears \"nobody\" and nothing changes") {
            val start = spies(identities = listOf(12, 0, 24), deck = listOf(3))
            val r = start.act(TargetChoice(Actions.CATCH, s(13)))
            r.public.first() shouldBe Nobody(Seat(0), s(13))
            r.model.board shouldBe start.model.board
            r.model.identities shouldBe start.model.identities
            r.model.sides shouldBe start.model.sides
        }

        test("SP-2: catching a partner looks exactly like a miss") {
            val partner = spies(identities = listOf(12, 0, 13, 24), sides = listOf(listOf(0, 2), listOf(1, 3)), deck = listOf(3))
            val miss = spies(identities = listOf(12, 0, 7, 24), sides = listOf(listOf(0, 2), listOf(1, 3)), deck = listOf(3))
            val a = partner.act(TargetChoice(Actions.CATCH, s(13)))
            val b = miss.act(TargetChoice(Actions.CATCH, s(13)))
            a.events shouldBe b.events
            a.model.board.isAlive(s(13)) shouldBe true
            a.model.identity(Seat(2)) shouldBe s(13)
        }

        test("trophies belong to the agency; reaching the goal wins for every partner and reveals everyone") {
            val start = spies(
                identities = listOf(12, 0, 13, 24),
                sides = listOf(listOf(0, 2), listOf(1, 3)),
                trophies = listOf(listOf(40, 41), emptyList()),
                removed = listOf(40, 41),
                deck = listOf(3),
                toMove = 2,
            )
            val r = start.act(TargetChoice(Actions.CATCH, s(12)))
            r.model.identity(Seat(0)) shouldBe s(12) // a partner: nobody
            val rival = spies(
                identities = listOf(12, 18, 13, 24),
                sides = listOf(listOf(0, 2), listOf(1, 3)),
                trophies = listOf(listOf(40, 41), emptyList()),
                removed = listOf(40, 41),
                deck = listOf(3),
                toMove = 2,
            ).act(TargetChoice(Actions.CATCH, s(18)))
            val outcome = Outcome(seats(0, 2), Reasons.TROPHIES)
            rival.state.outcome shouldBe outcome
            rival.state.agenda.pending.shouldBeNull()
            rival.model.sides[0].trophies shouldBe ids(40, 41, 18)
            rival.public.last() shouldBe GameOver(outcome, SpyReveal(ids(12, 3, 13, 24)))
            SpyRing.project(rival.state, Viewer.Spectator).let {
                it.pending.shouldBeNull()
                it.outcome shouldBe outcome
                it.reveal shouldBe SpyReveal(ids(12, 3, 13, 24))
            }
            SpyRing.legalActions(rival.state, Viewer.Player(Seat(1))).shouldBeEmpty()
        }

        test("a lone spy wins alone") {
            val r = spies(identities = listOf(12, 13, 24), trophies = listOf(listOf(40, 41, 42), emptyList(), emptyList()), removed = listOf(40, 41, 42),
                trophiesToWin = 4, deck = listOf(3)).act(TargetChoice(Actions.CATCH, s(13)))
            r.state.outcome shouldBe Outcome(seats(0), Reasons.TROPHIES)
        }

        test("with shared identities the caught spy's partners learn the new identity; otherwise they don't") {
            fun caught(share: Boolean) = spies(
                identities = listOf(12, 13, 30, 24),
                board = CITY.replace("20", "30"),
                sides = listOf(listOf(0, 2), listOf(1, 3)),
                deck = listOf(3),
                teamsShareIdentities = share,
            ).act(TargetChoice(Actions.CATCH, s(13)))
            caught(true).privateTo(3) shouldBe listOf(PartnerIdentity(Seat(1), s(3)))
            caught(false).privateTo(3).shouldBeEmpty()
            caught(true).privateTo(1) shouldBe listOf(YourIdentity(s(3)))
        }
    }

    context("interrogate") {
        test("every spy in N[target] raises a hand, the interrogator included, in seat order") {
            // Seat 0 at 12 interrogates 13: seats at 7 (next to 13) and 14 (next to 13) raise hands; 24 doesn't.
            val r = spies(identities = listOf(12, 14, 24, 7)).act(TargetChoice(Actions.INTERROGATE, s(13)))
            r.public.first() shouldBe Interrogated(Seat(0), s(13), seats(0, 1, 3))
            r.model.lastShift.shouldBeNull()
        }

        test("the spy who is the target raises a hand too, and you may interrogate yourself") {
            spies(identities = listOf(12, 13, 0)).act(TargetChoice(Actions.INTERROGATE, s(13))).public.first() shouldBe
                Interrogated(Seat(0), s(13), seats(0, 1))
            spies(identities = listOf(12, 18, 0)).act(TargetChoice(Actions.INTERROGATE, s(12))).public.first() shouldBe
                Interrogated(Seat(0), s(12), seats(0, 1))
        }

        test("a dead suspect can be interrogated") {
            spies(identities = listOf(12, 2, 24), board = CITY.replace(" 7 ", " 7x "))
                .act(TargetChoice(Actions.INTERROGATE, s(7))).public.first() shouldBe Interrogated(Seat(0), s(7), seats(0, 1))
        }
    }

    context("turns and views") {
        test("turns follow the order and wrap around") {
            val r = spies(identities = listOf(12, 0, 24), toMove = 2).act(TargetChoice(Actions.INTERROGATE, s(24)))
            r.state.agenda.pending!!.actor shouldBe Seat(0)
            r.model.turn shouldBe 5
        }

        test("a spy sees their own identity and side; partners' identities only when shared") {
            val state = spies(identities = listOf(12, 0, 13, 24), sides = listOf(listOf(0, 2), listOf(1, 3)))
            SpyRing.project(state, Viewer.Player(Seat(0))).me shouldBe SpyMeView(Seat(0), 0, s(12), listOf(SpyPartnerView(Seat(2), null)))
            val shared = spies(identities = listOf(12, 0, 13, 24), sides = listOf(listOf(0, 2), listOf(1, 3)), teamsShareIdentities = true)
            SpyRing.project(shared, Viewer.Player(Seat(3))).me shouldBe SpyMeView(Seat(3), 1, s(24), listOf(SpyPartnerView(Seat(1), s(0))))
            SpyRing.project(shared, Viewer.Spectator).let {
                it.me.shouldBeNull()
                it.reveal.shouldBeNull()
                it.teamPlay shouldBe true
                it.teamsShareIdentities shouldBe true
                it.sides shouldBe listOf(SpySideView(seats(0, 2), emptyList()), SpySideView(seats(1, 3), emptyList()))
            }
            SpyRing.project(state, Viewer.Player(Seat(7))).me.shouldBeNull()
        }

        test("teams for team-only events: the agency in team play, none in a free-for-all") {
            val teams = spies(identities = listOf(12, 0, 13, 24), sides = listOf(listOf(0, 2), listOf(1, 3)))
            SpyRing.teamOf(teams, Seat(2)) shouldBe 0
            SpyRing.teamOf(teams, Seat(3)) shouldBe 1
            SpyRing.teamOf(spies(identities = listOf(12, 0, 24)), Seat(1)).shouldBeNull()
        }

        test("the turn timer only nudges the spy whose turn it is") {
            SpyRing.onTimer(spies(identities = listOf(12, 0, 24), toMove = 1)) shouldBe Nudged(Seat(1))
        }

        test("an action no rule knows is refused before it reaches the rules") {
            spies(identities = listOf(12, 0, 24)).rejection(SimpleChoice("hack")) shouldBe Rejection.ILLEGAL_INPUT
        }

        test("the model refuses inconsistent sides and orders") {
            val ok = spies(identities = listOf(12, 0, 24)).model
            shouldThrow<IllegalArgumentException> { ok.copy(order = seats(0, 0, 1)) }
            shouldThrow<IllegalArgumentException> { ok.copy(sides = listOf(Side(seats(0, 1)))) }
            shouldThrow<IllegalArgumentException> { ok.copy(current = 3) }
            shouldThrow<IllegalArgumentException> { ok.copy(current = -1) }
        }
    }
})
