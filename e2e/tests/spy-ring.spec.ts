import { expect, test } from '@playwright/test'
import { closingShift, distance } from '../support/grid'
import type { Player } from '../support/player'
import { Session } from '../support/session'
import { fill, nameOf } from '../support/texts'

/**
 * Three spies on a TV, a laptop and two phones: everyone hunts the nearest rival, sliding them closer and
 * catching them once they stand next door. The first spy to move interrogates themselves, and the TV shows
 * the raised hand and the outlined square.
 */
test('a living-room session: three spies play Spy Ring until one holds four trophies', async ({
  browser,
}) => {
  const session = await Session.open(
    browser,
    [
      ['Ann', 'en', 'laptop'],
      ['Борис', 'ru', 'phone'],
      ['Cy', 'en', 'phone'],
    ],
    'spy-ring',
  )
  const [ann] = session.players
  const tv = session.tv
  const en = ann.t
  try {
    await test.step('the TV opens a Spy Ring room; three players join, one in Russian', async () => {
      const code = await session.openRoom('spy_games')
      for (const player of session.players) await player.join(code)
      await expect(tv.getByRole('heading', { name: en.modes.spy_games.name })).toBeVisible()
      // The VIP sees Spy Ring's house rules.
      await expect(ann.page.getByText(en.modes.spy_games.config.sevenPlayers.label)).toBeVisible()
      await ann.page.getByRole('button', { name: en.lobby.start }).click()
    })

    // Who hides as whom: every spy reads their own file; the test keeps the answers to steer the players.
    const identities = new Map<Player, number>()
    const trophies = new Map<Player, number>(session.players.map((p) => [p, 0]))

    await test.step('every spy learns their cover; the TV shows none of it', async () => {
      for (const player of session.players) {
        await expect(player.page.locator('.dossier__role')).toBeVisible()
        expect(await player.cover()).toBe(player.t.spy.youAreSpy)
        identities.set(player, await player.identity())
      }
      await expect(tv.locator('.dossier, [data-mine]')).toHaveCount(0)
      await expect(tv.getByText(fill(en.spy.log.startedAlone, { goal: 4 }))).toBeVisible()
    })

    let interrogated = false
    await test.step('they hunt each other until someone has four trophies', async () => {
      await session.playRound(async (player) => {
        const me = identities.get(player) as number
        if (!interrogated) {
          // The first spy to move questions themselves: their own hand goes up, on the TV too.
          interrogated = true
          await player.spyStrike('interrogate', me)
          const line = tv.locator('.spy-sides__member').filter({ hasText: player.name })
          await expect(line.getByText(en.spy.handUp)).toBeVisible()
          await expect(tv.locator('.board__cell[data-marked]').first()).toBeVisible()
          return
        }
        const grid = await player.grid()
        const rivals = session.players.filter((p) => p !== player)
        const near = rivals.find((r) => distance(grid, me, identities.get(r) as number) === 1)
        if (near) {
          const target = identities.get(near) as number
          expect(await player.spyTargets('catch')).toContain(target)
          await player.spyStrike('catch', target)
          const won = (trophies.get(player) as number) + 1
          trophies.set(player, won)
          // Unless that was the winning catch, the TV logs it and the caught spy hides as someone new.
          if (won < 4) {
            const log = tv.locator('.case-log')
            await expect(log).toContainText(`${player.name} caught ${nameOf(target, 'en')}`)
            await expect(log).toContainText(near.name)
            await expect.poll(() => near.identity()).not.toBe(target)
            identities.set(near, await near.identity())
          }
          return
        }
        const nearest = rivals
          .map((r) => identities.get(r) as number)
          .sort((a, b) => distance(grid, me, a) - distance(grid, me, b))[0]
        return player.shift(closingShift(grid, me, nearest, await player.shifts(grid)))
      })
    })

    await test.step('the winner is named on the TV and on every phone, and everyone is revealed', async () => {
      const winner = session.players.find((p) => trophies.get(p) === 4) as Player
      await expect(session.outcome).toContainText(fill(en.spy.over.winner, { name: winner.name }))
      for (const player of session.players)
        await expect(player.page.locator('.outcome')).toContainText(
          fill(player.t.spy.over.winner, { name: winner.name }),
        )
      await expect(tv.locator('.reveal__seat')).toHaveCount(3)
    })

    await session.expectNoErrors()
  } finally {
    await session.close()
  }
})
