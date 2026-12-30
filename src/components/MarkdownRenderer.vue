<script setup lang="ts">
import { ref, computed, watch, defineAsyncComponent, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useViewerStore } from '../stores/viewerStore'
import { findSection, useMarkdown } from '../composables/useMarkdown'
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

const { version, actionFor } = useMarkdown(
  computed(() => parts.value.body),
  contentEl,
  useDocumentLinks()
)

// Tells the contents panel to read the headings again
watch(version, () => viewerStore.renderVersion++, { immediate: true })

const section = computed(() => {
  const value = route.query.section
  return typeof value === 'string' ? value : ''
})

function scrollToSection() {
  if (!contentEl.value) return
  if (section.value) findSection(contentEl.value, section.value)?.scrollIntoView()
}

// Only when the document opens. A later change on disk must not move the page.
watch(version, scrollToSection, { once: true })
watch(section, async (now) => {
  await nextTick()
  if (now) scrollToSection()
  else contentEl.value?.parentElement?.scrollTo({ top: 0 }) // Back to before the jump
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
  if (href && href === router.resolve(route.fullPath).href) scrollToSection()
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
