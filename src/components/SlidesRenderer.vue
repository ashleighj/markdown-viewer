<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUiStore } from '../stores/uiStore'
import { useViewerStore } from '../stores/viewerStore'
import { useDeck } from '../composables/useDeck'
import { useDocumentLinks } from '../composables/useDocumentLinks'
import { fitText } from '../composables/fitText'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const viewerStore = useViewerStore()
const { deck, actionFor } = useDeck(computed(() => viewerStore.content), useDocumentLinks())

const deckEl = ref<HTMLElement | null>(null)
const slideEl = ref<HTMLElement | null>(null)
const isFullscreen = ref(false)
const wanted = ref(0) // from 0; may be past the end until the deck is ready

const total = computed(() => deck.value?.slides.length ?? 0)
const current = computed(() => Math.max(0, Math.min(total.value - 1, wanted.value)))
const ratio = computed(() => {
  const box = deck.value?.slides[current.value]?.viewBox.baseVal
  return box?.height ? box.width / box.height : 16 / 9
})

// The address keeps the slide, so a reload or a shared link opens it again.
// It can name a slide, a "#3" link inside a deck, or a line found by search.
let written = ''
let timer = 0

function readAddress() {
  const { slide, section, line } = route.query
  if (slide && slide === written) return // our own change
  if (line) {
    const starts = deck.value?.startLines ?? []
    wanted.value = Math.max(0, starts.filter((start) => start < Number(line)).length - 1)
  } else {
    wanted.value = Math.max(0, (Number(slide ?? section) || 1) - 1)
  }
}

function goTo(index: number) {
  wanted.value = Math.max(0, Math.min(total.value - 1, index))
  clearTimeout(timer)
  timer = window.setTimeout(() => {
    const { line: _line, section: _section, ...query } = route.query
    written = String(current.value + 1)
    router.replace({ query: { ...query, slide: written } }) // no extra Back step
  }, 150)
}

// Leaving for another document: do not write this deck's slide into its address.
watch(() => [route.path, route.query.u], () => clearTimeout(timer), { flush: 'sync' })
watch(() => [route.query.slide, route.query.section, route.query.line, viewerStore.jumps], readAddress, { immediate: true })
// A line can only be turned into a slide once the deck exists.
watch(deck, () => { if (route.query.line) readAddress() }, { once: true })

// Slides live in a shadow root, so the deck's styles and the app's stay apart.
const SLIDE_STYLES = `
:host { all: initial; }
.marpit, .marpit > svg { display: block; width: 100%; height: 100%; }
.image-problem { font-size: 0.7em; opacity: 0.6; border: 1px dashed; border-radius: 4px; padding: 0.2em 0.5em; }
.broken-link { color: #ef4444 !important; }
.no-page { cursor: pointer; text-decoration: underline dotted; }
`
const styles = document.createElement('style')
const holder = document.createElement('div')
holder.className = 'marpit'
const fonts = document.createElement('style')

watch([deck, current, slideEl], () => {
  if (!slideEl.value || !deck.value) return
  if (!slideEl.value.shadowRoot) {
    slideEl.value.attachShadow({ mode: 'open' }).append(styles, holder)
  }
  const css = SLIDE_STYLES + deck.value.css
  if (styles.textContent !== css) styles.textContent = css
  if (fonts.textContent !== deck.value.fontCss) fonts.textContent = deck.value.fontCss
  const slide = deck.value.slides[current.value]
  if (!slide) return holder.replaceChildren()
  if (slide.parentNode !== holder) holder.replaceChildren(slide)
  fitText(slide)
  document.fonts.ready.then(() => { if (slide.isConnected) fitText(slide) })
}, { flush: 'post' })

function onSlideClick(e: MouseEvent) {
  const link = (e.composedPath()[0] as Element).closest('a')
  const action = link && actionFor(link)
  if (!action) return
  e.preventDefault()
  action()
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await deckEl.value?.requestFullscreen()
  } catch {
    ui.notice = 'Fullscreen is not available here.'
  }
}

const onFullscreenChange = () => { isFullscreen.value = !!document.fullscreenElement }

function onKeydown(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
  if (ui.dialogOpen) return
  // Keys belong to whatever has focus, such as the tree, unless that is the deck.
  const target = e.target as HTMLElement
  if (target !== document.body && !deckEl.value?.contains(target)) return
  if (e.key === ' ' && target.tagName === 'BUTTON') return

  const actions: Record<string, () => void> = {
    ArrowRight: () => goTo(current.value + 1),
    PageDown: () => goTo(current.value + 1),
    ' ': () => goTo(current.value + (e.shiftKey ? -1 : 1)),
    ArrowLeft: () => goTo(current.value - 1),
    PageUp: () => goTo(current.value - 1),
    Home: () => goTo(0),
    End: () => goTo(total.value - 1),
    f: toggleFullscreen,
    F: toggleFullscreen,
  }
  const action = actions[e.key]
  if (!action) return
  e.preventDefault()
  action()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  document.addEventListener('fullscreenchange', onFullscreenChange)
  document.head.append(fonts)
  // The file was probably opened from the tree. Move focus here, so the keys work.
  const focused = document.activeElement
  if (!(focused instanceof HTMLInputElement)) deckEl.value?.focus({ preventScroll: true })
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  clearTimeout(timer)
  fonts.remove()
})
</script>

<template>
  <div
    ref="deckEl"
    class="marp-deck"
    :class="{ 'is-fullscreen': isFullscreen }"
    tabindex="-1"
    role="region"
    aria-roledescription="slide deck"
    aria-label="Slides"
  >
    <div class="marp-stage">
      <p v-if="deck?.problem" class="text-sm text-gray-600">
        These slides could not be shown: {{ deck.problem }}
      </p>
      <div
        v-else
        ref="slideEl"
        class="marp-slide-wrapper"
        :style="{ '--ratio': ratio }"
        @click="onSlideClick"
      />
    </div>

    <div v-if="total > 0" class="marp-controls print:hidden">
      <button class="marp-btn" :disabled="current === 0" aria-label="Previous slide" @click="goTo(current - 1)">
        ‹
      </button>
      <span class="marp-counter" aria-live="polite">{{ current + 1 }} / {{ total }}</span>
      <button class="marp-btn" :disabled="current >= total - 1" aria-label="Next slide" @click="goTo(current + 1)">
        ›
      </button>
      <button class="marp-btn" aria-label="Toggle fullscreen" @click="toggleFullscreen">
        {{ isFullscreen ? '⤓' : '⤢' }}
      </button>
    </div>
  </div>
</template>

<style>
.marp-deck {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  height: 100%;
  gap: 1rem;
  outline: none;
}
.marp-deck.is-fullscreen {
  background: #000;
}

/* The slide takes the largest size that fits, whatever its shape. */
.marp-stage {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 0;
  container-type: size;
}
.marp-slide-wrapper {
  width: min(100cqw, 100cqh * var(--ratio));
  aspect-ratio: var(--ratio);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.12);
  border-radius: 6px;
  overflow: hidden;
  /* Keeps position: fixed in a deck from covering the app. */
  contain: layout paint;
  background: #fff; /* decks have their own colours, whatever the app's theme */
}
.is-fullscreen .marp-slide-wrapper {
  box-shadow: none;
  border-radius: 0;
}

.marp-controls {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  background: var(--color-white);
  border: 1px solid var(--color-gray-200);
  border-radius: 9999px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.06);
}
.is-fullscreen .marp-controls {
  position: fixed;
  bottom: 1.5rem;
  left: 50%;
  transform: translateX(-50%);
  opacity: 0.2;
  transition: opacity 0.2s;
}
.is-fullscreen .marp-controls:hover,
.is-fullscreen .marp-controls:focus-within {
  opacity: 0.95;
}

.marp-btn {
  background: transparent;
  border: none;
  color: var(--color-gray-800);
  font-size: 1.25rem;
  line-height: 1;
  width: 2rem;
  height: 2rem;
  border-radius: 9999px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.marp-btn:hover:not(:disabled) {
  background: var(--color-gray-100);
}
.marp-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.marp-counter {
  font-variant-numeric: tabular-nums;
  font-size: 0.875rem;
  color: var(--color-gray-600);
  min-width: 4rem;
  text-align: center;
}
</style>
