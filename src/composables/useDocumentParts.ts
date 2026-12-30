import { isExternal } from './paths'

// Links and images, for both markdown pages and slides. Works on sanitised nodes that
// are not on the page yet.

/** What a link in the document should do. */
export type LinkTarget =
  | { href: string; broken?: boolean } // a page in this app
  | { href: string; newTab: true }
  | { action: () => void; title: string } // nothing to open, so do or explain something
  | null // leave it alone

export type ImageResult = { url: string } | { problem: string }

export interface DocumentOptions {
  resolveLink: (href: string) => LinkTarget
  resolveImage: (src: string) => Promise<ImageResult>
}

/**
 * Waits until local images have loaded, so their height is known. Works on images that
 * are not on the page yet. Gives up after a second, because lazy ones may never load.
 */
export async function imagesReady(root: ParentNode): Promise<void> {
  const images = [...root.querySelectorAll<HTMLImageElement>('img[src^="blob:"]')]
  const timeout = new Promise((done) => setTimeout(done, 1_000))
  await Promise.race([Promise.allSettled(images.map((img) => img.decode())), timeout])
}

export function message(className: string, text: string): HTMLElement {
  const el = document.createElement('span')
  el.className = className
  el.textContent = text
  return el
}

/** Finds url(...) in CSS. The address is the second group. */
export const CSS_URL = /url\(\s*(["']?)((?:(?!\1\s*\)).)*?)\1\s*\)/g

/** Frees blob: addresses and empties the list. */
export function release(urls: string[]) {
  for (const url of urls.splice(0)) URL.revokeObjectURL(url)
}

export function useDocumentParts(options: DocumentOptions) {
  const actions = new WeakMap<Element, () => void>()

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

    // Slides keep background images in inline styles.
    for (const el of root.querySelectorAll<HTMLElement>('[style*="url("]')) {
      const original = el.style.backgroundImage
      const local = [...original.matchAll(CSS_URL)].map((m) => m[2]).filter((src) => !isExternal(src))
      if (local.length === 0) continue
      el.style.backgroundImage = ''
      waiting.push(async () => {
        const urls = new Map<string, string>()
        for (const src of local) {
          const image = await load(src)
          if ('url' in image) urls.set(src, image.url)
        }
        if (isStale() || urls.size === 0) return
        el.style.backgroundImage = original.replace(CSS_URL, (all, _quote, src) =>
          isExternal(src) ? all : urls.has(src) ? `url("${urls.get(src)}")` : 'none'
        )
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

  return { setLinks, loadImages, actionFor: (el: Element) => actions.get(el) }
}
