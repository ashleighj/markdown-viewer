<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useFileTreeStore } from '../stores/fileTreeStore'
import { useSearchStore } from '../stores/searchStore'
import { SIDEBAR, useUiStore } from '../stores/uiStore'
import { useFileSystem } from '../composables/useFileSystem'
import WorkspaceItem from './WorkspaceItem.vue'
import SearchPanel from './SearchPanel.vue'

const router = useRouter()
const workspaceStore = useWorkspaceStore()
const fileTreeStore = useFileTreeStore()
const searchStore = useSearchStore()
const ui = useUiStore()
const { pickDirectory } = useFileSystem()

const sidebarStyle = computed(() => ({ width: `${ui.sidebarWidth}px` }))

const sidebarEl = ref<HTMLElement | null>(null)
const resizing = ref(false)

function startResize(e: PointerEvent) {
  if (e.button !== 0) return
  // Keeps the drag going when the pointer leaves the thin handle.
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  resizing.value = true
}

function resize(e: PointerEvent) {
  if (!resizing.value || !sidebarEl.value) return
  ui.setSidebarWidth(e.clientX - sidebarEl.value.getBoundingClientRect().left)
}

function resizeWithKeys(e: KeyboardEvent) {
  const width = {
    ArrowLeft: ui.sidebarWidth - 20,
    ArrowRight: ui.sidebarWidth + 20,
    Home: SIDEBAR.min,
    End: SIDEBAR.max,
  }[e.key]
  if (width === undefined) return
  e.preventDefault()
  e.stopPropagation() // slides use the same keys
  ui.setSidebarWidth(width)
}

async function addWorkspace() {
  const handle = await pickDirectory()
  if (!handle) return
  const ws = await workspaceStore.addWorkspace(handle)
  await fileTreeStore.scanDirectory(ws.id, handle)
  fileTreeStore.startPolling(ws.id, handle)
  await searchStore.buildIndex()
  router.push(`/ws/${ws.id}`)
}
</script>

<template>
  <aside
    v-if="ui.sidebarVisible"
    ref="sidebarEl"
    class="flex flex-col shrink-0 max-w-[80vw] border-r border-gray-200 bg-gray-50 overflow-hidden"
    :style="sidebarStyle"
  >
    <div class="p-3 border-b border-gray-200 space-y-2">
      <router-link
        to="/"
        class="block px-1 text-sm font-medium text-gray-600 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-blue-500"
      >
        Home
      </router-link>
      <!-- Search -->
      <SearchPanel />
    </div>

    <!-- Workspaces -->
    <div class="flex-1 overflow-y-auto thin-scrollbar" data-file-tree tabindex="0">
      <div v-if="workspaceStore.workspaces.length === 0" class="p-4 text-sm text-gray-400 text-center">
        No workspaces yet
      </div>
      <WorkspaceItem
        v-for="ws in workspaceStore.workspaces"
        :key="ws.id"
        :workspace="ws"
      />
    </div>

    <!-- Footer -->
    <div class="p-3 border-t border-gray-200 space-y-2">
      <button
        @click="addWorkspace"
        class="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-blue-500"
      >
        <span class="text-lg leading-none">+</span>
        Add Folder
      </button>
      <button
        @click="ui.showOpenUrlDialog = true"
        class="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-blue-500"
      >
        Open URL
        <kbd class="px-1 py-0.5 text-[10px] font-mono text-gray-400 bg-gray-100 border border-gray-200 rounded">⌘L</kbd>
      </button>
      <label class="flex items-center gap-2 text-xs text-gray-500 cursor-pointer">
        <input
          type="checkbox"
          :checked="ui.showIgnoredFiles"
          @change="ui.toggleIgnoredFiles()"
          class="rounded"
        >
        Show ignored files
      </label>
    </div>
  </aside>
  <div
    v-if="ui.sidebarVisible"
    role="separator"
    aria-label="Resize sidebar"
    aria-orientation="vertical"
    :aria-valuenow="ui.sidebarWidth"
    :aria-valuemin="SIDEBAR.min"
    :aria-valuemax="SIDEBAR.max"
    tabindex="0"
    title="Drag to resize. Double-click to reset."
    class="w-1.5 -mr-1.5 shrink-0 z-10 cursor-col-resize touch-none select-none hover:bg-blue-300 focus-visible:bg-blue-500 focus-visible:outline-none transition-colors"
    :class="{ 'bg-blue-400': resizing }"
    @pointerdown.prevent="startResize"
    @pointermove="resize"
    @pointerup="resizing = false"
    @pointercancel="resizing = false"
    @dblclick="ui.setSidebarWidth(SIDEBAR.default)"
    @keydown="resizeWithKeys"
  />
</template>
