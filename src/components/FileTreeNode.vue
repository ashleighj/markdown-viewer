<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFileTreeStore } from '../stores/fileTreeStore'
import { useViewerStore } from '../stores/viewerStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useUiStore } from '../stores/uiStore'
import { useOpenDocument } from '../composables/useOpenDocument'
import { ignoreRuleFor } from '../composables/useIgnore'
import type { FileNode } from '../types'

const props = defineProps<{
  node: FileNode
  workspaceId: string
  depth: number
}>()

const { openFile } = useOpenDocument()
const fileTreeStore = useFileTreeStore()
const viewerStore = useViewerStore()
const workspaceStore = useWorkspaceStore()
const ui = useUiStore()

const ignored = computed(() => props.node.ignored)
const expanded = computed(() => fileTreeStore.getExpanded(props.workspaceId).has(props.node.path))
const isActive = computed(() =>
  viewerStore.activeWorkspaceId === props.workspaceId &&
  viewerStore.activeFilePath === props.node.path
)
const showContextMenu = ref(false)
const contextMenuPos = ref({ x: 0, y: 0 })

// A folder with nothing but ignored files is hidden along with them.
const visible = computed(() =>
  ui.showIgnoredFiles || (!ignored.value && (props.node.count > 0 || !!props.node.unreadable))
)

function toggle() {
  if (props.node.type === 'directory') {
    fileTreeStore.toggleExpanded(props.workspaceId, props.node)
  }
}

function activate() {
  if (props.node.type === 'file') openFile(props.workspaceId, props.node.path)
  else toggle()
}

function onContextMenu(e: MouseEvent) {
  e.preventDefault()
  e.stopPropagation()
  contextMenuPos.value = { x: e.clientX, y: e.clientY }
  showContextMenu.value = true
}

function closeContextMenu() {
  showContextMenu.value = false
}

const ownRule = computed(() => ignoreRuleFor(props.node.path, props.node.type))
const rules = computed(() =>
  workspaceStore.workspaces.find((w) => w.id === props.workspaceId)?.ignorePatterns ?? []
)
const hasOwnRule = computed(() => rules.value.includes(ownRule.value))

async function setIgnored(ignore: boolean) {
  showContextMenu.value = false
  const others = rules.value.filter((p) => p !== ownRule.value)
  try {
    await workspaceStore.updateIgnorePatterns(
      props.workspaceId,
      ignore ? [...others, ownRule.value] : others
    )
  } catch {
    ui.notice = 'The ignore rule could not be saved.'
  }
}

function openIgnoreSettings() {
  showContextMenu.value = false
  ui.ignoreSettingsFor = props.workspaceId
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    activate()
  } else if (e.key === 'ArrowRight' && props.node.type === 'directory' && !expanded.value) {
    toggle()
  } else if (e.key === 'ArrowLeft' && props.node.type === 'directory' && expanded.value) {
    toggle()
  }
}
</script>

<template>
  <div v-if="visible">
    <div
      class="flex items-center gap-1 py-0.5 pr-3 cursor-pointer text-sm hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-blue-500 focus-visible:outline-offset-[-2px]"
      :class="{
        'bg-blue-50 text-blue-700': isActive,
        'text-gray-700': !isActive && !ignored,
        'text-gray-400 opacity-60': ignored,
      }"
      :style="{ paddingLeft: `${depth * 16 + 8}px` }"
      @click="activate"
      @contextmenu="onContextMenu"
      @keydown="handleKeydown"
      tabindex="0"
      role="treeitem"
      :aria-expanded="node.type === 'directory' ? expanded : undefined"
      :aria-selected="isActive"
    >
      <!-- Icon -->
      <span class="w-4 text-center text-xs text-gray-400 shrink-0">
        <template v-if="node.type === 'directory'">{{ expanded ? '▼' : '▶' }}</template>
        <template v-else>📄</template>
      </span>

      <!-- Name -->
      <span class="flex-1 truncate">{{ node.name }}</span>

      <!-- File count badge for directories -->
      <span v-if="node.unreadable" class="text-xs text-red-400 shrink-0">can’t read</span>
      <span v-else-if="node.type === 'directory' && !ignored" class="text-xs text-gray-400 shrink-0">
        {{ node.count }}
      </span>
    </div>

    <!-- Children -->
    <div v-if="node.type === 'directory' && expanded && node.children" role="group">
      <FileTreeNode
        v-for="child in node.children"
        :key="child.path"
        :node="child"
        :workspace-id="workspaceId"
        :depth="depth + 1"
      />
      <div
        v-if="node.children.length === 0"
        class="py-0.5 text-xs text-gray-400"
        :style="{ paddingLeft: `${(depth + 1) * 16 + 28}px` }"
      >
        {{ node.unreadable ? 'This folder could not be read' : 'No markdown files' }}
      </div>
    </div>

    <!-- Context menu -->
    <Teleport to="body">
      <div
        v-if="showContextMenu"
        class="fixed inset-0 z-50"
        @click="closeContextMenu"
        @contextmenu.prevent="closeContextMenu"
      >
        <div
          class="absolute bg-white border border-gray-200 rounded-lg shadow-lg py-1 min-w-[140px] z-50"
          :style="{ left: `${contextMenuPos.x}px`, top: `${contextMenuPos.y}px` }"
          role="menu"
        >
          <button
            v-if="!ignored"
            @click="setIgnored(true)"
            class="w-full px-3 py-1.5 text-sm text-left hover:bg-gray-100"
            role="menuitem"
          >
            Ignore
          </button>
          <button
            v-if="hasOwnRule"
            @click="setIgnored(false)"
            class="w-full px-3 py-1.5 text-sm text-left hover:bg-gray-100"
            role="menuitem"
          >
            Stop ignoring
          </button>
          <!-- Ignored by a wider rule, which only the settings can change -->
          <button
            v-if="ignored && !hasOwnRule"
            @click="openIgnoreSettings"
            class="w-full px-3 py-1.5 text-sm text-left hover:bg-gray-100"
            role="menuitem"
          >
            Ignore rules…
          </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>
