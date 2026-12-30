<script setup lang="ts">
import { computed, ref } from 'vue'
import { SIDEBAR, useUiStore } from '../stores/uiStore'
import { useAddFolder } from '../composables/useAddFolder'
import { useFileSystem } from '../composables/useFileSystem'
import { THEMES, useTheme } from '../composables/useTheme'
import FileTree from './FileTree.vue'
import SearchPanel from './SearchPanel.vue'

const ui = useUiStore()
const addFolder = useAddFolder()
const { isSupported } = useFileSystem()
const { theme } = useTheme()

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
</script>

<template>
  <aside
    v-if="ui.sidebarVisible"
    ref="sidebarEl"
    class="print:hidden flex flex-col shrink-0 max-w-[80vw] border-r border-gray-200 bg-gray-50 overflow-hidden"
    :style="sidebarStyle"
  >
    <div class="p-3 border-b border-gray-200 space-y-2">
      <div class="flex items-center justify-between">
        <router-link
          to="/"
          class="px-1 text-sm font-medium text-gray-600 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-blue-500"
        >
          Home
        </router-link>
        <button
          aria-label="Hide sidebar"
          title="Hide sidebar"
          class="px-1.5 text-gray-500 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-blue-500"
          @click="ui.toggleSidebar()"
        >
          «
        </button>
      </div>
      <!-- Search -->
      <SearchPanel />
    </div>

    <FileTree />

    <!-- Footer -->
    <div class="p-3 border-t border-gray-200 space-y-2">
      <button
        v-if="isSupported()"
        @click="addFolder"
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
        <kbd class="px-1 py-0.5 text-[10px] font-mono text-gray-500 bg-gray-100 border border-gray-200 rounded">O</kbd>
      </button>
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-xs text-gray-500">
        <label class="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            :checked="ui.showIgnoredFiles"
            class="rounded"
            @change="ui.toggleIgnoredFiles()"
          >
          Show ignored files
        </label>
        <select
          v-model="theme"
          aria-label="Theme"
          class="capitalize bg-white border border-gray-300 rounded px-1 py-0.5 focus-visible:outline-2 focus-visible:outline-blue-500"
        >
          <option v-for="name in THEMES" :key="name" :value="name">{{ name }}</option>
        </select>
      </div>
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
    class="print:hidden w-1.5 -mr-1.5 shrink-0 z-10 cursor-col-resize touch-none select-none hover:bg-blue-300 focus-visible:bg-blue-500 focus-visible:outline-none transition-colors"
    :class="{ 'bg-blue-400': resizing }"
    @pointerdown.prevent="startResize"
    @pointermove="resize"
    @pointerup="resizing = false"
    @pointercancel="resizing = false"
    @dblclick="ui.setSidebarWidth(SIDEBAR.default)"
    @keydown="resizeWithKeys"
  />
  <button
    v-if="!ui.sidebarVisible"
    aria-label="Show sidebar"
    title="Show sidebar"
    class="print:hidden shrink-0 self-stretch w-6 border-r border-gray-200 bg-gray-50 text-gray-500 hover:text-gray-900 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-blue-500 focus-visible:outline-offset-[-2px]"
    @click="ui.toggleSidebar()"
  >
    »
  </button>
</template>
