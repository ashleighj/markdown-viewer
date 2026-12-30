import { chromium, expect, test as base, type Page } from '@playwright/test'

/** File contents by path. PNG stands for a tiny valid image. */
export type Files = Record<string, string>
export const PNG = '\u0000PNG'
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

interface MockResponse {
  body: string
  delay?: number
  contentType?: string
  status?: number
}

export class App {
  private urls = new Map<string, MockResponse>()
  readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  readonly main = () => this.page.locator('main')
  readonly body = () => this.page.locator('.markdown-body')
  readonly tree = (name: string) =>
    this.page.getByRole('treeitem').filter({ has: this.page.getByText(name, { exact: true }) })
  readonly search = () => this.page.locator('[data-search-input]')
  readonly options = () => this.page.getByRole('listbox', { name: 'Search results' }).getByRole('option')
  readonly results = () => this.page.locator('aside mark')

  async start() {
    const { page } = this
    // No test may reach the real network. Use a regex: the glob "https://**" does not match.
    await page.context().route(/^https:/, async (route) => {
      const mock = this.urls.get(route.request().url())
      if (!mock) return route.abort()
      if (mock.delay) await new Promise((done) => setTimeout(done, mock.delay))
      await route
        .fulfill({
          status: mock.status ?? 200,
          headers: { 'access-control-allow-origin': '*' },
          contentType: mock.contentType ?? 'text/plain',
          body: mock.body,
        })
        .catch(() => {}) // the page may have moved on
    })
    // A folder in the browser's private storage is a real directory handle that can be
    // saved to IndexedDB, so it stands in for the system folder picker.
    await page.addInitScript(() => {
      window.showDirectoryPicker = async () =>
        (await navigator.storage.getDirectory()).getDirectoryHandle('notes', { create: true })
    })
    await page.goto('/')
  }

  /** Serves the app without its security policy, to test the sanitiser alone. */
  async withoutPolicy() {
    await this.page.route('/', async (route) => {
      const response = await route.fetch()
      const html = await response.text()
      const open = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
      expect(open).not.toBe(html)
      await route.fulfill({ response, body: open })
    })
    await this.page.goto('/')
    await this.page.reload()
  }

  mockUrl(url: string, response: string | MockResponse) {
    this.urls.set(url, typeof response === 'string' ? { body: response } : response)
  }

  async writeFiles(files: Files) {
    await this.page.evaluate(
      async ({ files, PNG, PNG_BASE64 }) => {
        const root = await navigator.storage.getDirectory()
        const top = await root.getDirectoryHandle('notes', { create: true })
        for (const [path, content] of Object.entries(files)) {
          const parts = path.split('/')
          const name = parts.pop()!
          let dir = top
          for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true })
          const writer = await (await dir.getFileHandle(name, { create: true })).createWritable()
          await writer.write(
            content === PNG ? Uint8Array.from(atob(PNG_BASE64), (c) => c.charCodeAt(0)) : content
          )
          await writer.close()
        }
      },
      { files, PNG, PNG_BASE64 }
    )
  }

  async addFolder(files: Files) {
    await this.writeFiles(files)
    await this.page.locator('aside').getByRole('button', { name: 'Add Folder' }).click()
    await expect(this.main()).toContainText('to start reading')
  }

  /** Opens a file from the tree and waits until it is on screen. */
  async open(name: string, visibleText?: string) {
    await this.tree(name).click()
    if (visibleText) await this.waitForText(visibleText)
  }

  /** Allows for the slides code, which is large and loads with the first deck. */
  async waitForText(text: string) {
    await expect(this.main()).toContainText(text, { timeout: 10_000 })
  }

  async openUrl(url: string) {
    await this.page.goto(`/#/url?u=${encodeURIComponent(url)}`)
  }

  async ignore(name: string) {
    await this.tree(name).click({ button: 'right' })
    await this.page.getByRole('menuitem', { name: 'Ignore' }).click()
  }

  async reload() {
    await this.page.reload()
    await expect(this.page.getByRole('treeitem').first()).toBeVisible()
  }
}

export const test = base.extend<{ app: App }>({
  // Private windows cannot be relied on to save directory handles, so use a real profile.
  context: async ({ launchOptions, viewport, baseURL, actionTimeout }, use, testInfo) => {
    const context = await chromium.launchPersistentContext(testInfo.outputPath('profile'), {
      ...launchOptions,
      viewport,
      baseURL,
    })
    context.setDefaultTimeout(actionTimeout ?? 5_000)
    await use(context)
    await context.close()
  },
  page: async ({ context }, use) => {
    await use(context.pages()[0] ?? (await context.newPage()))
  },
  app: async ({ page }, use) => {
    const app = new App(page)
    await app.start()
    await use(app)
  },
})

export { expect }
