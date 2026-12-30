import { ref, onUnmounted, watch, type Ref } from 'vue'
import type { TocEntry } from '../types'

// A heading counts as reached a little before it touches the top.
const MARGIN = 80

export function useToc(contentRef: Ref<HTMLElement | null>, version: Ref<number>) {
  const entries = ref<TocEntry[]>([])
  const activeId = ref<string | null>(null)
  let headings: HTMLElement[] = []
  let scroller: HTMLElement | null = null
  let chosen: string | null = null // clicked in the panel, kept until the person scrolls
  let frame = 0

  function readHeadings() {
    listen(contentRef.value?.parentElement ?? null)
    headings = [...(contentRef.value?.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6') ?? [])]
    entries.value = headings.map((el) => ({
      id: el.id,
      text: el.textContent ?? '',
      level: Number(el.tagName[1]),
    }))
    update()
  }

  function update() {
    if (!scroller) {
      activeId.value = null
      return
    }
    if (chosen && headings.some((h) => h.id === chosen)) {
      activeId.value = chosen
      return
    }
    const { scrollTop, clientHeight, scrollHeight } = scroller
    // The last sections may be too short to ever reach the top.
    const atEnd = scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 2
    const line = scroller.getBoundingClientRect().top + MARGIN
    const reached = atEnd ? headings : headings.filter((h) => h.getBoundingClientRect().top <= line)
    activeId.value = (reached.at(-1) ?? headings[0])?.id ?? null
  }

  function onScroll() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(update)
  }
  const onUserInput = () => { chosen = null }
  const USER_INPUT = ['wheel', 'touchmove', 'pointerdown', 'keydown']

  function listen(next: HTMLElement | null) {
    if (next === scroller) return
    scroller?.removeEventListener('scroll', onScroll)
    for (const type of USER_INPUT) scroller?.removeEventListener(type, onUserInput)
    scroller = next
    chosen = null
    scroller?.addEventListener('scroll', onScroll, { passive: true })
    for (const type of USER_INPUT) scroller?.addEventListener(type, onUserInput, { passive: true })
  }

  function scrollTo(id: string) {
    chosen = id
    activeId.value = id
    headings.find((h) => h.id === id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  watch([version, contentRef], readHeadings, { immediate: true, flush: 'post' })
  onUnmounted(() => {
    cancelAnimationFrame(frame)
    listen(null)
  })

  return { entries, activeId, scrollTo }
}
