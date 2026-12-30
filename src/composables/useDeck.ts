import { onUnmounted, shallowRef, watch, type Ref } from 'vue'
import { Marp } from '@marp-team/marp-core'
import { sanitizeSlide } from './sanitize'
import { isExternal } from './paths'
import { CSS_URL, imagesReady, release, useDocumentParts, type DocumentOptions } from './useDocumentParts'

export interface Deck {
  slides: SVGSVGElement[]
  css: string
  fontCss: string // for the page itself, because fonts do not load from a shadow root
  startLines: number[] // where each slide begins in the source, from 0
  problem?: string
}

const marp = new Marp({ html: true, math: false, script: false, inlineSVG: true })

function findFonts(css: string): string {
  // The only outside style sheet that the security policy allows
  const imports = css.match(/@import\s+(?:url\()?["']?https:\/\/fonts\.bunny\.net\/[^"')]*["']?\)?\s*;/g) ?? []
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(css)
  const faces = [...sheet.cssRules].filter((rule) => rule instanceof CSSFontFaceRule)
  return [...imports, ...faces.map((rule) => rule.cssText)].join('\n')
}

function render(source: string): Deck {
  const { html, css } = marp.render(source, { htmlAsArray: true })
  const slides = html.map((slide) => sanitizeSlide(slide).firstElementChild as SVGSVGElement)
  const tokens: { type: string; map: [number, number] | null }[] = marp.markdown.parse(source, {})
  const startLines = tokens
    .filter((token) => token.type === 'marpit_slide_open')
    .map((token) => token.map?.[0] ?? 0)
  return { slides, css, fontCss: findFonts(css), startLines }
}

/** Turns markdown into slides. When the source changes, swaps them once they are ready. */
export function useDeck(source: Ref<string>, options: DocumentOptions) {
  const deck = shallowRef<Deck | null>(null)
  const { setLinks, loadImages, actionFor } = useDocumentParts(options)
  let latest = 0
  let shownUrls: string[] = []

  /** Local images in the deck's own styles */
  async function loadCssImages(css: string, urls: string[], isStale: () => boolean): Promise<string> {
    const found = new Map<string, string>()
    for (const [, , src] of css.matchAll(CSS_URL)) {
      if (!src || isExternal(src) || src.startsWith('#') || found.has(src)) continue
      const image = await options.resolveImage(src)
      const url = 'url' in image ? image.url : 'data:,' // so nothing asks this app's server
      if (url.startsWith('blob:')) (isStale() ? [] : urls).push(url)
      found.set(src, url)
    }
    if (found.size === 0) return css
    return css.replace(CSS_URL, (all, _quote, src) => (found.has(src) ? `url("${found.get(src)}")` : all))
  }

  watch(
    source,
    async () => {
      const run = ++latest
      const isStale = () => run !== latest
      const urls: string[] = []
      let next: Deck
      try {
        next = render(source.value)
        const all = document.implementation.createHTMLDocument().createDocumentFragment()
        all.append(...next.slides)
        setLinks(all)
        const images = loadImages(all, urls, isStale)
        // Joins this document, which lets its images load before they are shown
        document.adoptNode(all)
        next.css = await loadCssImages(next.css, urls, isStale)
        if (deck.value) {
          await images
          await imagesReady(all)
        }
      } catch (e) {
        next = { slides: [], css: '', fontCss: '', startLines: [], problem: (e as Error).message }
      }
      if (isStale()) return release(urls)
      deck.value = next
      release(shownUrls)
      shownUrls = urls
    },
    { immediate: true }
  )

  onUnmounted(() => {
    latest++
    release(shownUrls)
  })

  return { deck, actionFor }
}
