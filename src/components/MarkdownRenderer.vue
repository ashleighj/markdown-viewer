<script setup lang="ts">
import { ref, computed, watch, defineAsyncComponent } from 'vue'
import { useRouter } from 'vue-router'
import { useViewerStore } from '../stores/viewerStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useMarkdown } from '../composables/useMarkdown'
import { useFileSystem } from '../composables/useFileSystem'
import { isMarpDocument } from '../composables/marpDetect'

const SlidesRenderer = defineAsyncComponent(() => import('./SlidesRenderer.vue'))

const router = useRouter()
const viewerStore = useViewerStore()
const workspaceStore = useWorkspaceStore()
const { resolveImageUrl: resolveImage } = useFileSystem()
const contentEl = ref<HTMLElement | null>(null)

const workspace = computed(() => {
  const id = viewerStore.activeWorkspaceId
  return id ? workspaceStore.workspaces.find(w => w.id === id) : null
})

const isMarp = computed(() => isMarpDocument(viewerStore.content))

const { html } = useMarkdown(
  computed(() => viewerStore.content),
  {
    async resolveImageUrl(src: string) {
      if (viewerStore.sourceUrl) {
        try {
          return new URL(src, viewerStore.sourceUrl).toString()
        } catch {
          return null
        }
      }
      if (!workspace.value || !viewerStore.activeFilePath) return null
      return resolveImage(
        workspace.value.directoryHandle,
        viewerStore.activeFilePath,
        src
      )
    },
  }
)

// Sync rendered HTML back to store for TOC
watch(html, (v) => {
  viewerStore.renderedHtml = v
})

function onClick(e: MouseEvent) {
  const target = (e.target as HTMLElement).closest('a')
  if (!target) return
  const href = target.getAttribute('href')
  if (!href) return

  // In-doc anchors: let the browser handle them
  if (href.startsWith('#')) return

  // Absolute URLs: let the browser handle them
  if (href.startsWith('http://') || href.startsWith('https://')) return

  e.preventDefault()

  // URL mode: resolve relative links against the source URL
  if (viewerStore.sourceUrl) {
    let resolved: URL
    try {
      resolved = new URL(href, viewerStore.sourceUrl)
    } catch {
      return
    }
    if (resolved.pathname.endsWith('.md') || resolved.pathname.endsWith('.markdown')) {
      router.push({ name: 'url', query: { u: resolved.toString() } })
    } else {
      window.open(resolved.toString(), '_blank', 'noopener,noreferrer')
    }
    return
  }

  // Workspace mode: resolve relative .md links within the workspace
  if (href.endsWith('.md') && viewerStore.activeWorkspaceId) {
    const currentDir = viewerStore.activeFilePath?.split('/').slice(0, -1).join('/') || ''
    const parts = [...currentDir.split('/').filter(Boolean), ...href.split('/').filter(Boolean)]
    const normalized: string[] = []
    for (const p of parts) {
      if (p === '..') normalized.pop()
      else if (p !== '.') normalized.push(p)
    }
    const resolvedPath = normalized.join('/')
    router.push(`/ws/${viewerStore.activeWorkspaceId}/${encodeURIComponent(resolvedPath)}`)
  }
}

defineExpose({ contentEl })
</script>

<template>
  <SlidesRenderer v-if="isMarp" />
  <div
    v-else
    ref="contentEl"
    class="markdown-body max-w-prose mx-auto"
    v-html="html"
    @click="onClick"
  />
</template>
