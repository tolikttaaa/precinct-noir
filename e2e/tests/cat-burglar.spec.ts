import { expect, test } from '@playwright/test'
import { closingShift } from '../support/grid'
import type { Player } from '../support/player'
import { Session } from '../support/session'
import { fill } from '../support/texts'

/**
 * A cat burglar and a police chief on a TV, a laptop and a phone. The cat burglar robs whoever is in reach and
 * slips into a disguise once; the chief swears in an officer (the cat burglar grabs a treasure for it), makes
 * one wrong arrest, then walks the city to bring the cat burglar next to the plainclothes officer and arrests
 * them.
 */
test('a living-room session: the chief catches the cat burglar in Cat Burglar', async ({
  browser,
}) => {
  const session = await Session.open(
    browser,
    [
      ['Ann', 'en', 'laptop'],
      ['Борис', 'ru', 'phone'],
    ],
    'cat-burglar',
  )
  const [ann, boris] = session.players
  const tv = session.tv
  const en = ann.t
  try {
    await test.step('the TV opens a Cat Burglar room; a laptop and a phone join', async () => {
      const code = await session.openRoom('master_thief')
      for (const player of session.players) await player.join(code)
      await expect(tv.getByRole('heading', { name: en.modes.master_thief.name })).toBeVisible()
      await expect(ann.page.getByText(en.modes.master_thief.config.matchPlay.label)).toBeVisible()
      await ann.page.getByRole('button', { name: en.lobby.start }).click()
    })

    let thief: Player = ann
    let chief: Player = boris
    let disguise = 0
    let plainclothes = 0

    await test.step('the cat burglar picks a cover; the TV shows the treasure and the uniforms, no secrets', async () => {
      await expect(ann.page.locator('.dossier__role')).toBeVisible()
      if (!(await ann.isThief())) [thief, chief] = [boris, ann]
      await expect(thief.page.locator('.pick')).toBeVisible()
      await thief.catPick(thief.t.cat.pick.choose_identity)
      disguise = await thief.identity()
      plainclothes = await chief.identity()
      await expect(tv.locator('.board__treasure')).toHaveCount(25)
      await expect(tv.locator('.board__cell[data-officer]')).toHaveCount(2)
      await expect(tv.locator('.cat-haul__count')).toContainText('0')
      await expect(tv.locator('.dossier, [data-mine]')).toHaveCount(0)
    })

    let chiefTurns = 0
    let thiefTurns = 0
    let disguised = false
    let missed = false
    await test.step('the cat burglar robs and hides; the chief swears in, misses once, then closes in', async () => {
      await session.playRound(async (player) => {
        if (player === thief) {
          // The free grab after a swearing-in: no tabs, any treasure.
          if (
            (await player.page.getByRole('tab', { name: player.t.cat.action.steal }).count()) === 0
          ) {
            const any = await player.catTargets('grab')
            await player.catStrike('grab', any[any.length - 1])
            await expect(tv.locator('.case-log')).toContainText('for free')
            return
          }
          thiefTurns++
          if (!disguised && thiefTurns === 3) {
            disguised = true
            const cards = await player.catDisguises()
            disguise = cards.find((id) => id !== disguise) as number
            await player.catDisguise(disguise)
            await expect(tv.locator('.case-log')).toContainText(en.cat.log.disguised)
            return
          }
          const reach = await player.catTargets('steal')
          if (reach.length > 0) return player.catStrike('steal', reach[0])
          const grid = await player.grid()
          return player.shift((await player.shifts(grid))[0])
        }
        // The chief: a decision of its own is the officer who goes home.
        if (await player.picking()) {
          await player.catPick(player.t.cat.pick.dismiss, 'last')
          return
        }
        chiefTurns++
        if (chiefTurns === 1) {
          await player.swearIn()
          await expect(tv.locator('.board__cell[data-officer]')).toHaveCount(3)
          return
        }
        const reach = await player.catTargets('accuse')
        if (!missed) {
          const wrong = reach.find((id) => id !== disguise)
          if (wrong !== undefined) {
            missed = true
            await player.catStrike('accuse', wrong)
            await expect(tv.locator('.case-log')).toContainText(`${player.name} accused`)
            return
          }
        }
        // The arrest waits until the cat burglar has shown a disguise, so the game shows every action.
        if (disguised && reach.includes(disguise)) return player.catStrike('accuse', disguise)
        const grid = await player.grid()
        const shifts = await player.shifts(grid)
        return player.shift(
          disguised ? closingShift(grid, plainclothes, disguise, shifts) : shifts[0],
        )
      })
    })

    await test.step('the chief wins; everyone sees it, the haul and who was who', async () => {
      await expect(session.outcome).toContainText(fill(en.duel.over.winner, { name: chief.name }))
      await expect(session.outcome).toContainText(en.cat.over.reason.thief_caught)
      for (const player of session.players)
        await expect(player.page.locator('.outcome')).toContainText(
          player.t.cat.over.reason.thief_caught,
        )
      await expect(tv.locator('.reveal__seat')).toHaveCount(2)
      expect(missed).toBe(true)
      expect(disguised).toBe(true)
    })

    await session.expectNoErrors()
  } finally {
    await session.close()
  }
})
