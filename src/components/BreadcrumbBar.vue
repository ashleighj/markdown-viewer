<script setup lang="ts">
import { computed } from 'vue'
import { useViewerStore } from '../stores/viewerStore'
import { useWorkspaceStore } from '../stores/workspaceStore'

const viewerStore = useViewerStore()
const workspaceStore = useWorkspaceStore()

const workspace = computed(() => {
  const id = viewerStore.activeWorkspaceId
  return id ? workspaceStore.workspaces.find(w => w.id === id) : null
})

interface Segment {
  label: string
  href?: string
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
  return [{ label: workspace.value.name }, ...parts.map((p) => ({ label: p }))]
})
</script>

<template>
  <nav v-if="segments.length > 0" class="flex items-start justify-between gap-4 px-6 py-2 text-sm text-gray-500 border-b border-gray-200 bg-white">
    <ol class="flex items-center gap-1 flex-wrap">
      <li v-for="(seg, i) in segments" :key="i" class="flex items-center gap-1">
        <span v-if="i > 0" class="text-gray-300">/</span>
        <a
          v-if="seg.href"
          :href="seg.href"
          target="_blank"
          rel="noopener noreferrer"
          class="hover:text-blue-600"
        >{{ seg.label }}</a>
        <span v-else :class="i === segments.length - 1 ? 'text-gray-800 font-medium break-all' : ''">{{ seg.label }}</span>
      </li>
    </ol>
    <button
      v-if="viewerStore.sourceUrl && viewerStore.status === 'ready'"
      :disabled="viewerStore.refreshing"
      class="shrink-0 hover:text-blue-600 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-500"
      @click="viewerStore.refreshUrl()"
    >
      {{ viewerStore.refreshing ? 'Refreshing…' : 'Refresh' }}
    </button>
  </nav>
</template>
