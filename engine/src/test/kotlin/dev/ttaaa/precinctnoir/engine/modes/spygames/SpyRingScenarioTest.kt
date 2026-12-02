package dev.ttaaa.precinctnoir.engine.modes.spygames

import dev.ttaaa.precinctnoir.engine.core.ids.Seat
import dev.ttaaa.precinctnoir.engine.core.legal.TargetChoice
import dev.ttaaa.precinctnoir.engine.core.legal.TargetOpt
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRing.Actions
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Caught
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Interrogated
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.Nobody
import dev.ttaaa.precinctnoir.engine.modes.spygames.SpyRingEvent.YourIdentity
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.collections.shouldContain
import io.kotest.matchers.shouldBe

/**
 * Situations equivalent to the worked examples in the original rulebook, rebuilt in our own terms
 * (the rulebook itself is never copied). Each pins one observable outcome a player would check.
 */
class SpyRingScenarioTest : FunSpec({

    test("interrogation example: questioning a neighbour raises the hands of the spy who is it, a spy next to it and the questioner") {
        // Seat 0 at 12 questions 13, where seat 2 hides; seat 1 at 8 is next to 13; seat 3 at 10 is two cells away.
        val r = spies(identities = listOf(12, 8, 13, 10)).act(TargetChoice(Actions.INTERROGATE, s(13)))
        r.public.first() shouldBe Interrogated(Seat(0), s(13), listOf(Seat(0), Seat(1), Seat(2)))
    }

    test("a catch from a real deal: the menu names only neighbours, and a hit hands the victim a fresh identity") {
        val start = SpyRing.setup(4, config(), seed = 2026).state
        val m = start.model
        val me = start.actor
        val catch = start.option<TargetOpt>(Actions.CATCH)
        catch.targets.toSet() shouldBe m.board.neighbors(m.identity(me)).toSet()
        val rival = m.seats.firstOrNull { it != me && m.identity(it) in catch.targets }
        val target = rival?.let(m::identity) ?: catch.targets.first()
        val r = start.act(TargetChoice(Actions.CATCH, target))
        if (rival == null) {
            r.public.first() shouldBe Nobody(me, target)
        } else {
            r.public.first() shouldBe Caught(me, target, rival, trophies = 1)
            r.privateTo(rival.index) shouldContain YourIdentity(r.model.identity(rival))
            r.model.board.isAlive(r.model.identity(rival)) shouldBe true
        }
    }

    test("a team game: a catch scores for the agency, and turns alternate between agencies") {
        val sides = listOf(listOf(0, 2), listOf(1, 3), listOf(4, 5))
        val start = spies(identities = listOf(12, 0, 18, 13, 4, 24), sides = sides, deck = listOf(3, 9, 15), toMove = 0)
        // Seat 0 catches seat 3 (agency 2's spy at 13).
        val first = start.act(TargetChoice(Actions.CATCH, s(13)))
        first.model.sides[0].trophies shouldBe ids(13)
        // The order interleaves the agencies: 0, 1, 4, 2, 3, 5.
        first.model.order shouldBe listOf(Seat(0), Seat(1), Seat(4), Seat(2), Seat(3), Seat(5))
        first.state.actor shouldBe Seat(1)
    }
})
