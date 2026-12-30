import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { test, expect } from './app'

// Shortcuts, navigation and appearance.

test('? can be typed in the search box', async ({ app, page }) => {
  await app.search().click()
  await page.keyboard.type('a?b')
  await expect(app.search()).toHaveValue('a?b')
})

test('? can be typed in the URL box', async ({ page, app }) => {
  await expect(app.main()).toContainText('Browse markdown')
  await page.locator('aside').getByRole('button', { name: /Open URL/ }).click()
  const input = page.getByRole('heading', { name: 'Open URL' }).locator('..').locator('input')
  await expect(input).toBeFocused()
  await page.keyboard.type('https://ok.test/a?b')
  await expect(input).toHaveValue('https://ok.test/a?b')
})

test('the sidebar has a Home link', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await page.locator('aside').getByRole('link', { name: 'Home' }).click()
  await expect(app.main()).toContainText('Browse markdown')
})

test('the favicon exists', async ({ page, app }) => {
  await expect(app.main()).toContainText('Browse markdown')
  const type = await page.evaluate(async () => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel=icon]')!
    return (await fetch(icon.href)).headers.get('content-type')
  })
  expect(type).toContain('image/')
})

test('the search shortcut works while the sidebar is hidden', async ({ app, page }) => {
  await expect(app.search()).toBeVisible()
  await page.keyboard.press('ControlOrMeta+b')
  await expect(app.search()).toBeHidden()
  await page.keyboard.press('ControlOrMeta+k')
  await expect(app.search()).toBeFocused()
})

test('arrow keys move through the tree', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'b.md': '# File B\n' })
  await app.tree('a.md').focus()
  await page.keyboard.press('ArrowDown')
  await expect(app.tree('b.md')).toBeFocused()
})

test('the sidebar can be resized', async ({ page, app }) => {
  await expect(app.main()).toContainText('Browse markdown')
  const handle = page.getByRole('separator', { name: 'Resize sidebar' })
  const width = async () => Math.round((await page.locator('aside').boundingBox())!.width)
  const dragTo = async (x: number) => {
    const box = (await handle.boundingBox())!
    await page.mouse.move(box.x + 2, 300)
    await page.mouse.down()
    await page.mouse.move(x, 320, { steps: 5 })
    await page.mouse.up()
  }
  await dragTo(400)
  expect(await width()).toBe(400)
  await page.mouse.move(500, 300) // released, so it must not follow
  expect(await width()).toBe(400)
  await dragTo(5)
  expect(await width()).toBe(180)
  await dragTo(1_000)
  expect(await width()).toBe(600)
  await handle.press('ArrowLeft')
  expect(await width()).toBe(580)
  await page.reload()
  await expect.poll(width).toBe(580)
  await handle.dblclick()
  expect(await width()).toBe(260)
})

test('dark mode follows the system setting', async ({ page, app }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(app.main()).toContainText('Browse markdown')
  await expect(page.locator('#app > div')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)')
})

const notes = (page: Page) => page.getByRole('treeitem').filter({ hasText: 'notes' }).first()

test('shortcuts: every one in the help works, with the sidebar shown and hidden', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# One\n\n## Two\n' })
  await app.open('a.md', 'One')
  const sidebar = page.getByRole('tree')
  for (const hidden of [false, true]) {
    const prepare = async () => {
      if ((await sidebar.isVisible()) === hidden) await page.keyboard.press('ControlOrMeta+b')
      await expect(sidebar).toBeVisible({ visible: !hidden })
    }
    await prepare()
    await page.keyboard.press('ControlOrMeta+k')
    await expect(app.search()).toBeFocused()
    await prepare()
    await page.keyboard.press('ControlOrMeta+Shift+e')
    await expect(page.locator('[role=treeitem]:focus')).toHaveCount(1)
    await prepare()
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await page.keyboard.press('o')
    await expect(page.getByRole('dialog', { name: 'Open URL' }).getByLabel('Address')).toBeFocused()
    await page.keyboard.press('ControlOrMeta+k') // not from behind a dialog
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.keyboard.press('ControlOrMeta+\\')
    await expect(page.getByRole('navigation', { name: 'Table of contents' })).toHaveCount(0)
    await page.keyboard.press('ControlOrMeta+\\')
    await expect(page.getByRole('navigation', { name: 'Table of contents' })).toBeVisible()
    await page.keyboard.press('?')
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toContainText('Search')
    await page.keyboard.press('Escape')
  }
})

test("the browser's own find and address bar are left alone", async ({ app, page }) => {
  await expect(app.main()).toContainText('Browse markdown')
  await page.evaluate(() => {
    Object.assign(window, { taken: [] })
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) (window as unknown as { taken: string[] }).taken.push(e.key)
      e.preventDefault()
    })
  })
  for (const key of ['f', 'l', 'p', 'o', 'a']) await page.keyboard.press(`ControlOrMeta+${key}`)
  expect(await page.evaluate(() => (window as unknown as { taken: string[] }).taken)).toEqual([])
})

test('the tree works from the keyboard', async ({ app, page }) => {
  await app.addFolder({ 'docs/deep/x.md': '# X\n', 'docs/y.md': '# Y\n', 'z.md': '# Z\n' })
  const focused = page.locator('[role=treeitem]:focus')
  await expect(page.locator('[role=treeitem][tabindex="0"]')).toHaveCount(1)
  await page.keyboard.press('ControlOrMeta+Shift+e')
  await page.keyboard.press('Home')
  await expect(focused).toContainText('notes')
  await page.keyboard.press('ArrowRight') // already open, so to the first child
  await expect(focused).toContainText('docs')
  await page.keyboard.press('ArrowRight') // opens
  await expect(app.tree('y.md')).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(focused).toContainText('deep')
  await page.keyboard.press('ArrowLeft') // closed already, so to the parent
  await expect(focused).toContainText('docs')
  await page.keyboard.press('End')
  await expect(focused).toContainText('z.md')
  await page.keyboard.press('Enter')
  await expect(app.body()).toContainText('Z')
  await expect(page.locator('[role=treeitem][tabindex="0"]')).toHaveCount(1)
  // The menu, by keyboard alone
  await page.keyboard.press('Shift+F10')
  await expect(page.getByRole('menuitem', { name: 'Ignore' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(focused).toContainText('z.md')
  await page.keyboard.press('Shift+F10')
  await page.keyboard.press('Enter')
  await expect(app.tree('z.md')).toHaveCount(0)
  await expect(page.locator('[role=treeitem][tabindex="0"]')).toHaveCount(1) // still reachable
})

test('a folder can be renamed and removed from the keyboard, after a question', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await app.open('a.md', 'File A')
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+F10')
  await page.keyboard.press('Enter')
  await page.keyboard.type('journal')
  await page.keyboard.press('Enter')
  const folder = page.getByRole('treeitem').filter({ hasText: 'journal' })
  await expect(folder).toBeVisible()
  const askToRemove = async () => {
    await folder.focus()
    await page.keyboard.press('Shift+F10')
    await page.keyboard.press('ArrowUp') // wraps to the last
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Remove “journal”?' })).toContainText('not changed')
  }
  await askToRemove()
  await page.keyboard.press('Escape')
  await expect(folder).toBeFocused()
  await askToRemove()
  await page.getByRole('button', { name: 'Remove', exact: true }).press('Enter')
  await expect(folder).toHaveCount(0)
  await expect(app.main()).toContainText('Browse markdown')
  await page.reload()
  await expect(page.locator('aside')).toContainText('No folders yet')
})

test('the tree opens to the current file, and breadcrumbs lead back to it', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n\n[deep](x/y/z.md)\n', 'x/y/z.md': '# Zed\n' })
  await app.open('a.md', 'File A')
  await app.body().getByText('deep').click()
  await expect(app.tree('z.md')).toHaveAttribute('aria-selected', 'true')
  await app.tree('x').click()
  await expect(app.tree('z.md')).toHaveCount(0) // stays closed
  await page.keyboard.press('ControlOrMeta+b')
  await app.main().getByRole('button', { name: 'y' }).click()
  await expect(app.tree('y')).toBeFocused()
  await expect(app.tree('z.md')).toBeVisible()
})

test('a hidden sidebar stays hidden, and can be brought back with the mouse', async ({ app, page }) => {
  await page.getByRole('button', { name: 'Hide sidebar' }).click()
  await page.reload()
  await expect(app.main()).toContainText('Browse markdown')
  await expect(app.search()).toHaveCount(0)
  await page.getByRole('button', { name: 'Show sidebar' }).click()
  await expect(app.search()).toBeVisible()
})

test('a recent URL can be removed', async ({ app, page }) => {
  app.mockUrl('https://ok.test/a.md', '# From the web\n')
  await app.openUrl('https://ok.test/a.md')
  await app.waitForText('From the web')
  await page.goto('/#/')
  await app.main().getByRole('button', { name: 'Remove https://ok.test/a.md' }).click()
  await expect(app.main()).not.toContainText('ok.test')
  await page.reload()
  await expect(app.main()).toContainText('Browse markdown')
  await expect(app.main()).not.toContainText('ok.test')
})

test('the theme can be chosen, and is remembered', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n\n```js\nconst a = 1\n```\n\n```mermaid\ngraph TD; A-->B\n```\n' })
  await app.open('a.md', 'File A')
  const box = app.body().locator('.mermaid-diagram .node rect').first()
  await expect(box).toBeVisible()
  const fill = () => box.evaluate((el) => getComputedStyle(el).fill)
  const light = await fill()
  await page.getByLabel('Theme').selectOption('dark')
  await expect.poll(fill).not.toBe(light)
  await expect(app.body().locator('.shiki')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await page.reload()
  await expect(page.locator('html')).toHaveClass('dark')
  await page.getByLabel('Theme').selectOption('light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).not.toHaveClass('dark')
})

test('printing leaves out everything but the document, in light colours', async ({ app, page }) => {
  await app.addFolder({ 'a.md': `# File A\n\n${'text\n\n'.repeat(200)}the end\n` })
  await app.open('a.md', 'File A')
  await page.getByLabel('Theme').selectOption('dark')
  await page.emulateMedia({ media: 'print' })
  await expect(app.search()).toBeHidden()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.locator('#app > div')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  // The whole document takes part, not just one screen of it.
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(5_000)
})

test('a browser without folder access can still open URLs', async ({ app, page }) => {
  await page.addInitScript(() => { delete (window as Partial<Window>).showDirectoryPicker })
  await page.reload()
  await expect(app.main()).toContainText('Opening URLs works in any browser')
  await expect(page.getByRole('button', { name: 'Add Folder' })).toHaveCount(0)
  app.mockUrl('https://ok.test/a.md', '# From the web\n')
  await app.openUrl('https://ok.test/a.md')
  await expect(app.body()).toContainText('From the web')
})

for (const theme of ['light', 'dark']) {
  test(`no serious accessibility problems (${theme})`, async ({ app, page }) => {
    test.setTimeout(60_000)
    const check = async (where: string) => {
      // Decks bring their own themes, which are not ours to fix.
      const { violations } = await new AxeBuilder({ page }).exclude('.marp-slide-wrapper').analyze()
      const serious = violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${where}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`)
      expect.soft(serious).toEqual([])
    }
    app.mockUrl('https://ok.test/a.md', '# From the web\n')
    app.mockUrl('https://ok.test/page', { body: '<h1>x</h1>', contentType: 'text/html' })
    await app.openUrl('https://ok.test/a.md')
    await app.waitForText('From the web')
    await page.getByLabel('Theme').selectOption(theme)
    await page.goto('/#/')
    await expect(app.main()).toContainText('ok.test')
    await check('home')
    await app.addFolder({
      'docs/b.md': '# B\n',
      'node_modules/x/a.md': '# X\n',
      'deck.md': '---\nmarp: true\n---\n\n# Deck\n\n---\n\n# Two\n',
      'a.md':
        '---\ntitle: x\n---\n\n# File A\n\ntext `code` [b](docs/b.md) [gone](gone.md) [py](x.py) ~~old~~\n\n> quote\n\n- [x] done\n\n###### Small\n\n![no](gone.png)\n\n```js\n// note\nconst a = "b"\n```\n\n```nope\nplain\n```\n\n| a | b |\n|--|--|\n| 1 | 2 |\n',
    })
    await page.getByLabel('Show ignored files').check()
    await app.open('a.md', 'Image not found')
    await expect(app.body().locator('.shiki')).toBeVisible()
    await check('document')
    await app.search().fill('a')
    await expect(app.options().first()).toBeVisible()
    await check('search')
    await page.keyboard.press('Escape')
    await notes(page).click({ button: 'right' })
    await check('menu')
    await page.getByRole('menuitem', { name: 'Ignore rules…' }).click()
    await check('ignore rules')
    await page.keyboard.press('Escape')
    await app.tree('a.md').focus()
    await page.keyboard.press('?')
    await check('help')
    await page.keyboard.press('Escape')
    await app.body().getByText('py').click()
    await check('notice')
    await app.open('deck.md', 'Deck')
    await check('deck')
    await app.openUrl('https://ok.test/page')
    await app.waitForText('web page')
    await check('web page')
  })
}
