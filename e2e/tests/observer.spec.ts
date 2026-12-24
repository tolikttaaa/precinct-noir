import { expect, test } from '@playwright/test'
import { PACE } from '../support/player'
import { Session } from '../support/session'
import { fill, nameOf, TEXTS } from '../support/texts'

/**
 * An observer in a Shadow Duel: the VIP lets observers in, someone opens the watch link on a laptop and sees
 * every secret, everyone else is told someone is watching, and the VIP sends the observer away mid-game.
 */
test('an observer sees every secret until the VIP sends them away', async ({ browser }) => {
  const session = await Session.open(
    browser,
    [
      ['Ann', 'en', 'laptop'],
      ['Bob', 'en', 'phone'],
    ],
    'observer',
  )
  const [ann, bob] = session.players
  const en = TEXTS.en
  const watcher = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const eye = await watcher.newPage()
  try {
    let code = ''
    await test.step('the VIP lets observers in, and someone opens the watch link', async () => {
      code = await session.openRoom()
      for (const player of session.players) await player.join(code)
      await eye.goto(`/watch/${code}`)
      await eye.getByRole('button', { name: en.observer.action }).click()
      await expect(eye.getByRole('alert')).toContainText(fill(en.errors.observers_off, { code }))

      await ann.page.getByRole('switch', { name: en.lobby.observers }).click()
      await expect(ann.page.getByText(`/watch/${code}`, { exact: false })).toBeVisible()
      await eye.getByRole('button', { name: en.observer.action }).click()
      await expect(eye.getByText(en.observer.waiting)).toBeVisible()
      const badge = fill(en.observer.badge_one, { count: 1 })
      for (const page of [session.tv, ann.page, bob.page, eye])
        await expect(page.getByText(badge)).toBeVisible()
      await eye.waitForTimeout(PACE)
    })

    await test.step('the observer sees who hides where; the players and the TV still don’t', async () => {
      await ann.page.getByRole('button', { name: en.lobby.start }).click()
      for (const player of session.players)
        await expect(player.page.locator('.dossier__role')).toBeVisible()
      const killer = (await ann.role()) === 'killer' ? ann : bob
      const hiding = await killer.identity()
      // The secrets are in the folder's File tab; the Game tab is open first.
      await expect(eye.getByRole('tab', { name: en.observer.folder.game })).toHaveAttribute(
        'aria-selected',
        'true',
      )
      await eye.getByRole('tab', { name: en.observer.folder.file }).click()
      const truth = eye.getByRole('region', { name: en.observer.xray })
      await expect(truth).toBeVisible()
      await expect(truth.getByText(en.observer.deck)).toBeVisible()
      const tag = eye.locator('.board__tag', { hasText: killer.name })
      await expect(tag).toBeVisible()
      await expect(
        eye.locator('.board__cell', { has: tag }).getByText(nameOf(hiding, 'en')),
      ).toBeVisible()
      await expect(truth).toContainText(nameOf(hiding, 'en'))
      for (const page of [session.tv, ann.page, bob.page])
        await expect(page.locator('.board__tag, .xray')).toHaveCount(0)
      await eye.waitForTimeout(PACE * 3)
    })

    await test.step('the VIP sends the observer away mid-game', async () => {
      await ann.sheet('more')
      await ann.page.getByRole('button', { name: en.game.sendObserversAway }).click()
      await ann.page.getByRole('button', { name: en.game.sendObserversConfirm }).click()
      await expect(
        eye.getByRole('heading', { name: fill(en.endings.observers_off, { code }) }),
      ).toBeVisible()
      for (const page of [session.tv, ann.page, bob.page])
        await expect(page.locator('.masthead__watching')).toHaveCount(0)
      await eye.reload()
      await expect(
        eye.getByRole('heading', { name: fill(en.observer.title, { code }) }),
      ).toBeVisible()
    })

    await session.expectNoErrors()
  } finally {
    await watcher.close()
    await session.close()
  }
})
