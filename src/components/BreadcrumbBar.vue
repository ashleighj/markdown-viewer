<script setup lang="ts">
import { computed } from 'vue'
import { useViewerStore } from '../stores/viewerStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useReveal } from '../composables/useReveal'

const viewerStore = useViewerStore()
const workspaceStore = useWorkspaceStore()

const reveal = useReveal()

const workspace = computed(() => {
  const id = viewerStore.activeWorkspaceId
  return id ? workspaceStore.workspaces.find(w => w.id === id) : null
})

interface Segment {
  label: string
  href?: string
  reveal?: string // a folder to show in the sidebar
}

const segments = computed<Segment[]>(() => {
  // URL mode
  if (viewerStore.sourceUrl) {
    if (!viewerStore.activeFilePath) return []
    try {
      const u = new URL(viewerStore.sourceUrl)
      const fileName = u.pathname.split('/').filter(Boolean).pop() || u.hostname
      return [
        { label: u.hostname, href: `${u.protocol}//${u.hostname}` },
        { label: fileName },
      ]
    } catch {
      return [{ label: viewerStore.activeFilePath }]
    }
  }

  // Workspace mode
  if (!workspace.value || !viewerStore.activeFilePath) return []
  const parts = viewerStore.activeFilePath.split('/')
  return [
    { label: workspace.value.name, reveal: '' },
    ...parts.map((label, i) =>
      i < parts.length - 1 ? { label, reveal: parts.slice(0, i + 1).join('/') } : { label }
    ),
  ]
})
</script>

<template>
  <nav v-if="segments.length > 0" aria-label="Location" class="print:hidden flex items-start justify-between gap-4 px-6 py-2 text-sm text-gray-500 border-b border-gray-200 bg-white">
    <ol class="flex items-center gap-1 flex-wrap">
      <li v-for="(seg, i) in segments" :key="i" class="flex items-center gap-1">
        <span v-if="i > 0" class="text-gray-400" aria-hidden="true">/</span>
        <a
          v-if="seg.href"
          :href="seg.href"
          target="_blank"
          rel="noopener noreferrer"
          class="hover:text-link"
        >{{ seg.label }}</a>
        <button
          v-else-if="seg.reveal !== undefined"
          title="Show in sidebar"
          class="hover:text-link focus-visible:outline-2 focus-visible:outline-blue-500"
          @click="reveal(viewerStore.activeWorkspaceId!, seg.reveal)"
        >{{ seg.label }}</button>
        <span v-else :class="i === segments.length - 1 ? 'text-gray-800 font-medium break-all' : ''">{{ seg.label }}</span>
      </li>
    </ol>
    <button
      v-if="viewerStore.sourceUrl && viewerStore.status === 'ready'"
      :disabled="viewerStore.refreshing"
      class="shrink-0 hover:text-link disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-500"
      @click="viewerStore.refreshUrl()"
    >
      {{ viewerStore.refreshing ? 'Refreshing…' : 'Refresh' }}
    </button>
  </nav>
</template>
