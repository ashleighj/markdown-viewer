<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFileTreeStore } from '../stores/fileTreeStore'
import { useViewerStore } from '../stores/viewerStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useUiStore } from '../stores/uiStore'
import { useOpenDocument } from '../composables/useOpenDocument'
import { ignoreRuleFor } from '../composables/useIgnore'
import type { FileNode } from '../types'
import ContextMenu, { type MenuItem } from './ContextMenu.vue'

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
const menu = ref<{ x: number; y: number } | null>(null)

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

const ownRule = computed(() => ignoreRuleFor(props.node.path, props.node.type))
const rules = computed(() =>
  workspaceStore.workspaces.find((w) => w.id === props.workspaceId)?.ignorePatterns ?? []
)
const hasOwnRule = computed(() => rules.value.includes(ownRule.value))

async function setIgnored(ignore: boolean) {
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

const menuItems = computed<MenuItem[]>(() => {
  if (hasOwnRule.value) return [{ label: 'Stop ignoring', run: () => setIgnored(false) }]
  if (!ignored.value) return [{ label: 'Ignore', run: () => setIgnored(true) }]
  // Ignored by a wider rule, which only the settings can change
  return [{ label: 'Ignore rules…', run: () => { ui.ignoreSettingsFor = props.workspaceId } }]
})
</script>

<template>
  <div v-if="visible">
    <div
      class="flex items-center gap-1 py-0.5 pr-3 cursor-pointer text-sm hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-blue-500 focus-visible:outline-offset-[-2px]"
      :class="{
        'bg-blue-50 text-link': isActive,
        'text-gray-700': !isActive && !ignored,
        'text-gray-500 italic': ignored && !isActive,
      }"
      :style="{ paddingLeft: `${depth * 16 + 8}px` }"
      @click="activate"
      @contextmenu.prevent.stop="menu = { x: $event.clientX, y: $event.clientY }"
      :data-item="`${workspaceId}/${node.path}`"
      tabindex="-1"
      role="treeitem"
      :aria-level="depth + 1"
      :aria-expanded="node.type === 'directory' ? expanded : undefined"
      :aria-selected="isActive"
    >
      <!-- Icon -->
      <span class="w-4 text-center text-xs text-gray-500 shrink-0" aria-hidden="true">
        <template v-if="node.type === 'directory'">{{ expanded ? '▼' : '▶' }}</template>
        <template v-else>📄</template>
      </span>

      <!-- Name -->
      <span class="flex-1 truncate">{{ node.name }}</span>

      <!-- File count badge for directories -->
      <span v-if="node.unreadable" class="text-xs text-red-600 shrink-0">can’t read</span>
      <span v-else-if="node.type === 'directory' && !ignored" class="text-xs text-gray-500 shrink-0">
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
        class="py-0.5 text-xs text-gray-500"
        :style="{ paddingLeft: `${(depth + 1) * 16 + 28}px` }"
      >
        {{ node.unreadable ? 'This folder could not be read' : 'No markdown files' }}
      </div>
    </div>

    <ContextMenu v-if="menu" v-bind="menu" :items="menuItems" @close="menu = null" />
  </div>
</template>
