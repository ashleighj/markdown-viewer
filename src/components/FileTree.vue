<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useFileTreeStore } from '../stores/fileTreeStore'
import { useViewerStore } from '../stores/viewerStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useTreeKeys } from '../composables/useTreeKeys'
import WorkspaceItem from './WorkspaceItem.vue'

const trees = useFileTreeStore()
const viewer = useViewerStore()
const workspaces = useWorkspaceStore()
const treeEl = ref<HTMLElement | null>(null)
const { onFocusIn, onKeydown } = useTreeKeys(treeEl)

// Shows where the open file is. Only when it opens, so folders can be closed afterwards.
watch(
  () => {
    const id = viewer.activeWorkspaceId
    const ready = id && trees.trees[id]?.lastScanned
    return ready && viewer.activeFilePath ? `${id}/${viewer.activeFilePath}` : null
  },
  async (item) => {
    if (!item) return
    trees.openTo(viewer.activeWorkspaceId!, viewer.activeFilePath!)
    await nextTick()
    treeEl.value?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  },
  { immediate: true, flush: 'post' }
)
</script>

<template>
  <div class="flex-1 overflow-y-auto thin-scrollbar">
    <p v-if="workspaces.workspaces.length === 0" class="p-4 text-sm text-gray-500 text-center">No folders yet</p>
    <div
      ref="treeEl"
      :role="workspaces.workspaces.length ? 'tree' : undefined"
      :aria-label="workspaces.workspaces.length ? 'Files' : undefined"
      @focusin="onFocusIn"
      @keydown="onKeydown"
    >
      <WorkspaceItem v-for="ws in workspaces.workspaces" :key="ws.id" :workspace="ws" />
    </div>
  </div>
</template>
