import { test, expect } from './app'

// Phase 7: interface. The first four get an early fix in phase 2 or are checked there.
// Tests for features that do not exist yet describe the plan. Adjust their selectors
// if the finished design differs.

test.fail('? can be typed in the search box', async ({ app, page }) => {
  await app.search().click()
  await page.keyboard.type('a?b')
  await expect(app.search()).toHaveValue('a?b')
})

test.fail('? can be typed in the URL box', async ({ page, app }) => {
  await expect(app.main()).toContainText('Browse markdown')
  await page.locator('aside').getByRole('button', { name: /Open URL/ }).click()
  const input = page.getByRole('heading', { name: 'Open URL' }).locator('..').locator('input')
  await expect(input).toBeFocused()
  await page.keyboard.type('https://ok.test/a?b')
  await expect(input).toHaveValue('https://ok.test/a?b')
})

test.fail('the sidebar has a Home link', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await page.locator('aside').getByRole('link', { name: 'Home' }).click()
  await expect(app.main()).toContainText('Browse markdown')
})

test.fail('the favicon exists', async ({ page, app }) => {
  await expect(app.main()).toContainText('Browse markdown')
  const type = await page.evaluate(async () => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel=icon]')!
    return (await fetch(icon.href)).headers.get('content-type')
  })
  expect(type).toContain('image/')
})

// Becomes ⌘K in phase 7.
test.fail('the search shortcut works while the sidebar is hidden', async ({ app, page }) => {
  await expect(app.search()).toBeVisible()
  await page.keyboard.press('ControlOrMeta+b')
  await expect(app.search()).toBeHidden()
  await page.keyboard.press('ControlOrMeta+f')
  await expect(app.search()).toBeFocused()
})

test.fail('arrow keys move through the tree', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'b.md': '# File B\n' })
  await app.tree('a.md').focus()
  await page.keyboard.press('ArrowDown')
  await expect(app.tree('b.md')).toBeFocused()
})

test.fail('the sidebar can be resized', async ({ page, app }) => {
  await expect(app.main()).toContainText('Browse markdown')
  await expect(page.getByRole('separator', { name: /sidebar/i })).toBeVisible()
})

test.fail('dark mode follows the system setting', async ({ page, app }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(app.main()).toContainText('Browse markdown')
  await expect(page.locator('#app > div')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)')
})
