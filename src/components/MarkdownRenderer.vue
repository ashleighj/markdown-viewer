<script setup lang="ts">
import { ref, computed, watch, defineAsyncComponent, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useViewerStore } from '../stores/viewerStore'
import { findLine, findSection, useMarkdown } from '../composables/useMarkdown'
import { useDocumentLinks } from '../composables/useDocumentLinks'
import { splitFrontMatter } from '../composables/frontMatter'
import { isMarpDocument } from '../composables/marpDetect'

const SlidesRenderer = defineAsyncComponent(() => import('./SlidesRenderer.vue'))

const route = useRoute()
const router = useRouter()
const viewerStore = useViewerStore()
const contentEl = ref<HTMLElement | null>(null)

const isMarp = computed(() => isMarpDocument(viewerStore.content))
const parts = computed(() => splitFrontMatter(viewerStore.content))

const { version, settled, actionFor } = useMarkdown(
  computed(() => parts.value.body),
  contentEl,
  useDocumentLinks()
)

// Tells the contents panel to read the headings again
watch(version, () => viewerStore.renderVersion++, { immediate: true })

// Where the address points: a section, or a line found by search
const section = computed(() => String(route.query.section ?? ''))
const line = computed(() => Number(route.query.line) || 0)
const frontMatterEl = ref<HTMLDetailsElement | null>(null)

function goToTarget() {
  if (!contentEl.value) return
  if (section.value) {
    findSection(contentEl.value, section.value)?.scrollIntoView()
  } else if (line.value > parts.value.bodyLine) {
    findLine(contentEl.value, line.value - parts.value.bodyLine - 1)?.scrollIntoView({ block: 'center' })
  } else if (line.value && frontMatterEl.value) {
    frontMatterEl.value.open = true
    frontMatterEl.value.scrollIntoView({ block: 'center' })
  }
}

function markLine() {
  if (!contentEl.value || line.value <= parts.value.bodyLine) return
  const el = findLine(contentEl.value, line.value - parts.value.bodyLine - 1)
  el?.classList.add('found-line')
  setTimeout(() => el?.classList.remove('found-line'), 2_500)
}

// Only when the document opens. A later change on disk must not move the page.
watch(version, () => {
  goToTarget()
  // Images and diagrams above can still push the target away, so aim again once they
  // are in place, unless the person has started scrolling.
  let touched = false
  const scroller = contentEl.value?.parentElement
  const stop = () => { touched = true }
  const events = ['wheel', 'touchmove', 'pointerdown', 'keydown']
  for (const type of events) scroller?.addEventListener(type, stop, { once: true, passive: true })
  watch(settled, () => {
    if (!touched) goToTarget()
    for (const type of events) scroller?.removeEventListener(type, stop)
    markLine()
  }, { once: true })
}, { once: true })

watch([section, line, () => viewerStore.jumps], async (_now, [oldSection, oldLine]) => {
  await nextTick()
  if (section.value || line.value) {
    goToTarget()
    markLine()
  } else if (oldSection || oldLine) {
    contentEl.value?.parentElement?.scrollTo({ top: 0 }) // Back to before the jump
  }
})

function onClick(e: MouseEvent) {
  const link = (e.target as Element).closest('a')
  if (!link) return
  const action = actionFor(link)
  if (action) {
    e.preventDefault()
    action()
    return
  }
  // Following a link to the section already in the address changes nothing, so scroll here.
  const href = link.getAttribute('href')
  if (href && href === router.resolve(route.fullPath).href) goToTarget()
}

function onEnter(e: KeyboardEvent) {
  actionFor(e.target as Element)?.()
}

defineExpose({ contentEl })
</script>

<template>
  <SlidesRenderer v-if="isMarp" />
  <template v-else>
    <details
      v-if="parts.frontMatter"
      ref="frontMatterEl"
      class="max-w-prose mx-auto mb-4 text-gray-500 border border-gray-200 rounded-md px-3 py-2"
    >
      <summary class="cursor-pointer select-none text-xs">Document properties</summary>
      <pre class="mt-2 text-xs whitespace-pre-wrap font-mono">{{ parts.frontMatter }}</pre>
    </details>
    <!-- Filled by useMarkdown -->
    <div
      ref="contentEl"
      class="markdown-body max-w-prose mx-auto"
      @click="onClick"
      @keydown.enter="onEnter"
    />
  </template>
</template>
