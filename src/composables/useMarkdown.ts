import { onUnmounted, ref, watch, type Ref } from 'vue'
import MarkdownIt from 'markdown-it'
import GithubSlugger from 'github-slugger'
import { isExternal } from './paths'
import { sanitizeMarkdown } from './sanitize'

const md = new MarkdownIt({ html: true, linkify: true, typographer: false })

// Column alignment is an inline style by default, which the sanitiser removes.
for (const rule of ['th_open', 'td_open']) {
  md.renderer.rules[rule] = (tokens, idx, options, _env, self) => {
    const token = tokens[idx]
    const align = /^text-align:(left|center|right)$/.exec(token.attrGet('style') ?? '')
    if (align) {
      token.attrs = token.attrs!.filter(([name]) => name !== 'style')
      token.attrJoin('class', `cell-${align[1]}`)
    }
    return self.renderToken(tokens, idx, options)
  }
}

// Task lists: "[ ]" or "[x]" at the start of a list item becomes a checkbox.
md.core.ruler.before('inline', 'task-lists', ({ tokens }) => {
  for (let i = 2; i < tokens.length; i++) {
    if (tokens[i].type !== 'inline' || tokens[i - 1].type !== 'paragraph_open') continue
    if (tokens[i - 2].type !== 'list_item_open') continue
    const box = /^\[([ xX])\]\s+/.exec(tokens[i].content)
    if (!box) continue
    tokens[i].content = tokens[i].content.slice(box[0].length)
    tokens[i].meta = { checked: box[1] !== ' ' }
    tokens[i - 2].attrJoin('class', 'task-list-item')
  }
})
md.core.ruler.after('inline', 'task-list-boxes', (state) => {
  for (const token of state.tokens) {
    if (token.type !== 'inline' || token.meta?.checked === undefined) continue
    const box = new state.Token('html_inline', '', 0)
    box.content = `<input type="checkbox"${token.meta.checked ? ' checked' : ''}> `
    token.children!.unshift(box)
  }
})

// Records the source line of each block, so search can open a file at a match.
md.core.ruler.push('source-lines', (state) => {
  for (const token of state.tokens) {
    if (token.map && token.nesting !== -1 && token.type !== 'inline') {
      token.attrSet('data-line', String(token.map[0]))
    }
  }
})

/** Finds the block, or the line of code, that a source line (from 0) ended up in. */
export function findLine(root: HTMLElement, line: number): Element | null {
  let best: HTMLElement | null = null
  let bestLine = -1
  for (const el of root.querySelectorAll<HTMLElement>('[data-line]')) {
    const start = Number(el.dataset.line)
    if (start <= line && start >= bestLine) {
      best = el
      bestLine = start
    }
  }
  // Skips the opening fence
  const codeLine = best?.matches('.shiki') && best.querySelectorAll('.line')[line - bestLine - 1]
  return codeLine || best
}

/** What a link in the document should do. */
export type LinkTarget =
  | { href: string; broken?: boolean } // a page in this app
  | { href: string; newTab: true }
  | { action: () => void; title: string } // nothing to open, so do or explain something
  | null // leave it alone

export type ImageResult = { url: string } | { problem: string }

export interface MarkdownOptions {
  resolveLink: (href: string) => LinkTarget
  resolveImage: (src: string) => Promise<ImageResult>
}

// Prefix for ids that come from the document, so they cannot clash with the app's own.
const ID_PREFIX = 'doc-'

export function findSection(root: HTMLElement, section: string): Element | null {
  const find = (id: string) => root.querySelector(`#${CSS.escape(ID_PREFIX + id)}`)
  return find(section) ?? find(section.toLowerCase())
}

function addIds(root: DocumentFragment) {
  // Ids inside a drawing are used by the drawing itself.
  for (const el of root.querySelectorAll('[id]:not(svg, svg *)')) el.id = ID_PREFIX + el.id
  for (const el of root.querySelectorAll('a[name]:not([id])')) {
    el.id = ID_PREFIX + el.getAttribute('name')
  }
  const slugger = new GithubSlugger()
  for (const heading of root.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    const slug = slugger.slug(heading.textContent ?? '')
    if (!heading.id) heading.id = ID_PREFIX + slug
  }
}

let diagramCount = 0

async function drawDiagram(source: string): Promise<{ svg: string } | { problem: string }> {
  const { default: mermaid } = await import('mermaid')
  mermaid.initialize({
    startOnLoad: false,
    theme: 'default',
    securityLevel: 'strict',
    suppressErrorRendering: true,
  })
  const id = `mermaid-${diagramCount++}`
  try {
    return { svg: (await mermaid.render(id, source)).svg }
  } catch (e) {
    document.getElementById(`d${id}`)?.remove()
    const reason = e instanceof Error ? e.message.split('\n')[0] : 'unknown error'
    return { problem: `This diagram could not be drawn: ${reason}` }
  }
}

async function highlight(code: string, lang: string): Promise<string | null> {
  const { bundledLanguages, codeToHtml } = await import('shiki')
  if (!Object.hasOwn(bundledLanguages, lang)) return null
  return codeToHtml(code, { lang, theme: 'github-light' })
}

/** Turns HTML made by Shiki or Mermaid into an element. Not for document content. */
function trustedElement(html: string): Element {
  const template = document.createElement('template')
  template.innerHTML = html
  return template.content.firstElementChild!
}

/**
 * Waits until local images have loaded, so their height is known. Works on images that
 * are not on the page yet. Gives up after a second, because lazy ones may never load.
 */
async function imagesReady(root: ParentNode): Promise<void> {
  const images = [...root.querySelectorAll<HTMLImageElement>('img[src^="blob:"]')]
  const timeout = new Promise((done) => setTimeout(done, 1_000))
  await Promise.race([Promise.allSettled(images.map((img) => img.decode())), timeout])
}

function message(className: string, text: string): HTMLElement {
  const el = document.createElement('span')
  el.className = className
  el.textContent = text
  return el
}

/**
 * Renders markdown into `target`. Text appears at once; code colours, images and
 * diagrams are filled in as they become ready. If the source changes later, the new
 * version is finished first and then swapped in, keeping the scroll position.
 * `version` goes up after each change of content.
 */
export function useMarkdown(
  source: Ref<string>,
  target: Ref<HTMLElement | null>,
  options: MarkdownOptions
) {
  const version = ref(0)
  const settled = ref(false) // images and diagrams have their final size
  const actions = new WeakMap<Element, () => void>()
  let latest = 0
  let shownUrls: string[] = [] // blob: addresses in use by the page

  function release(urls: string[]) {
    for (const url of urls.splice(0)) URL.revokeObjectURL(url)
  }

  function setLinks(root: DocumentFragment) {
    for (const a of root.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      const link = options.resolveLink(a.getAttribute('href')!)
      if (!link) continue
      if ('action' in link) {
        a.removeAttribute('href')
        a.setAttribute('role', 'button')
        a.tabIndex = 0
        a.title = link.title
        a.classList.add('no-page')
        actions.set(a, link.action)
        continue
      }
      a.setAttribute('href', link.href)
      if ('newTab' in link) {
        a.target = '_blank'
        a.rel = 'noopener noreferrer'
      } else if (link.broken) {
        a.classList.add('broken-link')
        a.title = 'File not found'
      }
    }
  }

  async function loadImages(root: DocumentFragment, urls: string[], isStale: () => boolean) {
    // Take the addresses away before the images join the page, so the browser never
    // asks this app's own server for them.
    const waiting: (() => Promise<void>)[] = []

    const load = async (src: string): Promise<ImageResult> => {
      const image = await options.resolveImage(src)
      if ('url' in image && image.url.startsWith('blob:')) {
        if (isStale()) URL.revokeObjectURL(image.url)
        else urls.push(image.url)
      }
      return image
    }

    for (const el of root.querySelectorAll('img[srcset], source[srcset]')) {
      const candidates = el.getAttribute('srcset')!.split(/,\s+/).map((c) => c.trim().split(/\s+/))
      if (candidates.every(([src]) => isExternal(src))) continue
      el.removeAttribute('srcset')
      waiting.push(async () => {
        const loaded: string[] = []
        for (const [src, size = ''] of candidates) {
          const image = isExternal(src) ? { url: src } : await load(src)
          if ('url' in image) loaded.push(`${image.url} ${size}`.trim())
        }
        if (loaded.length > 0 && !isStale()) el.setAttribute('srcset', loaded.join(', '))
      })
    }

    for (const img of root.querySelectorAll('img[src]')) {
      const src = img.getAttribute('src')!
      if (isExternal(src)) continue
      img.removeAttribute('src')
      waiting.push(async () => {
        const image = await load(src)
        if (isStale()) return
        if ('url' in image) img.setAttribute('src', image.url)
        else img.replaceWith(message('image-problem', image.problem))
      })
    }

    return Promise.all(waiting.map((start) => start()))
  }

  async function finishCode(blocks: HTMLElement[], isStale: () => boolean) {
    for (const code of blocks) {
      const lang = /(?:^|\s)language-(\S+)/.exec(code.className)?.[1].toLowerCase()
      const pre = code.parentElement
      if (!lang || pre?.tagName !== 'PRE') continue
      const text = code.textContent!.replace(/\n$/, '')

      if (lang === 'mermaid') {
        const drawing = await drawDiagram(text)
        if (isStale()) return
        if ('svg' in drawing) {
          const figure = document.createElement('div')
          figure.className = 'mermaid-diagram'
          figure.append(trustedElement(drawing.svg))
          figure.dataset.line = code.dataset.line
          pre.replaceWith(figure)
        } else {
          pre.before(message('diagram-problem', drawing.problem))
        }
        continue
      }

      const html = await highlight(text, lang).catch(() => null) // leave it plain
      if (isStale()) return
      if (!html) continue
      const block = trustedElement(html) as HTMLElement
      block.dataset.line = code.dataset.line
      pre.replaceWith(block)
    }
  }

  async function render() {
    const run = ++latest
    const isStale = () => run !== latest

    const el = target.value
    if (!el) {
      release(shownUrls)
      version.value++
      return
    }

    // The fragment belongs to a separate document, so nothing in it loads yet.
    const fragment = sanitizeMarkdown(md.render(source.value))
    addIds(fragment)
    setLinks(fragment)
    const blocks = [...fragment.querySelectorAll<HTMLElement>('pre > code')]
    const urls: string[] = []
    const finished = Promise.all([loadImages(fragment, urls, isStale), finishCode(blocks, isStale)])

    if (el.hasChildNodes()) {
      // Joins this document, which lets its images load before they are shown
      document.adoptNode(fragment)
      await finished
      await imagesReady(fragment)
      if (isStale()) return release(urls)
    }

    const scroller = el.parentElement
    const top = scroller?.scrollTop ?? 0
    el.replaceChildren(fragment)
    if (scroller) scroller.scrollTop = top
    release(shownUrls)
    shownUrls = urls
    version.value++
    await finished
    await imagesReady(el)
    if (!isStale()) settled.value = true
  }

  watch([source, target], render, { immediate: true, flush: 'post' })

  onUnmounted(() => {
    latest++
    release(shownUrls)
  })

  return { version, settled, actionFor: (el: Element) => actions.get(el) }
}
