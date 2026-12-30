<script setup lang="ts">
import { ref, computed, nextTick } from 'vue'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useFileTreeStore } from '../stores/fileTreeStore'
import { useUiStore } from '../stores/uiStore'
import { useConnect } from '../composables/useConnect'
import ContextMenu, { type MenuItem } from './ContextMenu.vue'
import type { Workspace } from '../types'
import FileTreeNode from './FileTreeNode.vue'

const props = defineProps<{ workspace: Workspace }>()

const workspaceStore = useWorkspaceStore()
const fileTreeStore = useFileTreeStore()
const connect = useConnect()
const ui = useUiStore()
const expanded = computed(() => !fileTreeStore.collapsed.has(props.workspace.id))
const connected = computed(() => workspaceStore.permissions[props.workspace.id] !== 'needed')
const editing = ref(false)
const editName = ref('')
const renameInput = ref<HTMLInputElement | null>(null)
const menu = ref<{ x: number; y: number } | null>(null)

const tree = computed(() => fileTreeStore.getTree(props.workspace.id))
const fileCount = computed(() => tree.value.nodes.reduce((sum, n) => sum + n.count, 0))
const firstScan = computed(() => tree.value.lastScanned === null && !tree.value.error)

// The whole row reconnects, so that it works from the keyboard like the rest of the tree.
function activate() {
  if (editing.value) return
  if (!connected.value) return connect(props.workspace, { ask: true })
  const { collapsed } = fileTreeStore
  if (!collapsed.delete(props.workspace.id)) collapsed.add(props.workspace.id)
}

async function startRename() {
  editName.value = props.workspace.name
  editing.value = true
  await nextTick()
  renameInput.value?.focus()
  renameInput.value?.select()
}

// Enter closes the box, which also fires blur, so only the first call may save.
async function finishRename() {
  if (!editing.value) return
  editing.value = false
  const name = editName.value.trim()
  if (!name || name === props.workspace.name) return
  try {
    await workspaceStore.renameWorkspace(props.workspace.id, name)
  } catch {
    ui.notice = 'The new name could not be saved.'
  }
}

const menuItems: MenuItem[] = [
  { label: 'Rename', run: startRename },
  { label: 'Ignore rules…', run: () => { ui.ignoreSettingsFor = props.workspace.id } },
  { label: 'Remove', run: () => { ui.removing = props.workspace.id }, danger: true },
]
</script>

<template>
  <div class="select-none">
    <!-- Workspace header -->
    <div
      class="flex items-center gap-1 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-500 focus-visible:outline-offset-[-2px]"
      :data-item="`${workspace.id}/`"
      role="treeitem"
      aria-level="1"
      tabindex="-1"
      :aria-expanded="connected ? expanded : undefined"
      @click="activate"
      @contextmenu.prevent="menu = { x: $event.clientX, y: $event.clientY }"
    >
      <span class="text-xs text-gray-500 w-4 text-center" aria-hidden="true">{{ expanded && connected ? '▼' : '▶' }}</span>

      <template v-if="editing">
        <input
          v-model="editName"
          @keydown.enter="finishRename"
          @blur="finishRename"
          @keydown.escape.stop="editing = false"
          aria-label="Folder name"
          @click.stop
          class="flex-1 px-1 py-0 text-sm border border-blue-400 rounded outline-none"
          ref="renameInput"
        >
      </template>
      <template v-else>
        <span class="flex-1 truncate">{{ workspace.name }}</span>
      </template>

      <span v-if="connected && !firstScan" class="text-xs text-gray-500">{{ fileCount }}</span>
      <span v-if="connected && firstScan" class="text-xs text-gray-500 animate-pulse">...</span>
      <span v-if="!connected" class="text-xs font-normal text-link">Reconnect</span>
    </div>

    <!-- File tree -->
    <div v-if="expanded && connected" class="pb-1" role="group" :aria-label="workspace.name">
      <div v-if="tree.error" class="px-6 py-1 text-xs text-red-600">{{ tree.error }}</div>
      <div v-else-if="fileCount === 0 && !firstScan" class="px-6 py-2 text-xs text-gray-500">
        No markdown files found
      </div>
      <FileTreeNode
        v-for="node in tree.nodes"
        :key="node.path"
        :node="node"
        :workspace-id="workspace.id"
        :depth="1"
      />
    </div>

    <ContextMenu v-if="menu" v-bind="menu" :items="menuItems" @close="menu = null" />
  </div>
</template>
