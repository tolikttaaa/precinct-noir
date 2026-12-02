import { expect, test } from '@playwright/test'
import { closingShift, distance } from '../support/grid'
import type { Player } from '../support/player'
import { Session } from '../support/session'
import { fill } from '../support/texts'

/**
 * A hitman and a sleuth on a TV, a laptop and a phone. The hitman walks the city towards each target and
 * kills it; the sleuth keeps bluffing by exposing themselves, so each wrong guess sends a face-down name
 * back and the list gets shorter. The hitman finishes the list.
 */
test('a living-room session: the hitman works through the list in The Hit List', async ({
  browser,
}) => {
  const session = await Session.open(
    browser,
    [
      ['Ann', 'en', 'laptop'],
      ['Борис', 'ru', 'phone'],
    ],
    'hit-list',
  )
  const [ann, boris] = session.players
  const tv = session.tv
  const en = ann.t
  try {
    await test.step('the TV opens a Hit List room; a laptop and a phone join', async () => {
      const code = await session.openRoom('hitman_sleuth')
      for (const player of session.players) await player.join(code)
      await expect(tv.getByRole('heading', { name: en.modes.hitman_sleuth.name })).toBeVisible()
      await expect(
        ann.page.getByText(en.modes.hitman_sleuth.config.hitListVisibleToHitman.label),
      ).toBeVisible()
      await ann.page.getByRole('button', { name: en.lobby.start }).click()
    })

    let hitman: Player = ann
    let sleuth: Player = boris
    const identities = new Map<Player, number>()

    await test.step('the sleuth picks a cover; the TV stamps the first target and keeps secrets', async () => {
      await expect(ann.page.locator('.dossier__role')).toBeVisible()
      if (!(await ann.isHitman())) [hitman, sleuth] = [boris, ann]
      await expect(sleuth.page.locator('.pick')).toBeVisible()
      identities.set(sleuth, await sleuth.hitChooseIdentity())
      identities.set(hitman, await hitman.identity())
      await expect(tv.locator('.board__cell[data-target]')).toHaveCount(1)
      await expect(tv.locator('.hit-list__back')).toHaveCount(3)
      await expect(tv.locator('.dossier, [data-mine]')).toHaveCount(0)
    })

    let bluffs = 0
    await test.step('the hitman kills down the list while the sleuth bluffs', async () => {
      await session.playRound(async (player) => {
        if (player === sleuth) {
          // A cover lost to the hitman: pick a new one first.
          if (await player.picking()) {
            identities.set(player, await player.hitChooseIdentity())
            return
          }
          const me = identities.get(player) as number
          const left = await tv.locator('.hit-list__back').count()
          await player.hitStrike('expose', me)
          if (bluffs++ === 0) {
            await expect(tv.locator('.case-log')).toContainText(`${player.name} pointed at`)
            await expect(tv.locator('.hit-list__back')).toHaveCount(Math.max(left - 1, 0))
          }
          return
        }
        const me = identities.get(player) as number
        const grid = await player.grid()
        const target = await player.hitTarget()
        if (distance(grid, me, target) === 1) return player.hitStrike('kill', target)
        return player.shift(closingShift(grid, me, target, await player.shifts(grid)))
      })
    })

    await test.step('the hitman wins; everyone sees it and who was who', async () => {
      await expect(session.outcome).toContainText(fill(en.duel.over.winner, { name: hitman.name }))
      await expect(session.outcome).toContainText(en.hit.over.reason.list_complete)
      for (const player of session.players)
        await expect(player.page.locator('.outcome')).toContainText(
          player.t.hit.over.reason.list_complete,
        )
      await expect(tv.locator('.reveal__seat')).toHaveCount(2)
    })

    await session.expectNoErrors()
  } finally {
    await session.close()
  }
})
