<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useFileTreeStore } from '../stores/fileTreeStore'
import { useViewerStore } from '../stores/viewerStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useConnect } from '../composables/useConnect'
import { useLiveRefresh } from '../composables/useLiveRefresh'
import DocumentView from '../components/DocumentView.vue'

const route = useRoute()
const trees = useFileTreeStore()
const viewer = useViewerStore()
const workspaces = useWorkspaceStore()
const connect = useConnect()

const workspaceId = computed(() => route.params.workspaceId as string)
const path = computed(() => route.params.path as string) // already decoded
const workspace = computed(() => workspaces.workspaces.find((w) => w.id === workspaceId.value))

// What has to happen before a file can open. Later scans do not change the answer.
const state = computed(() => {
  if (!workspaces.loaded) return 'waiting'
  if (!workspace.value) return 'no-workspace'
  const permission = workspaces.permissions[workspaceId.value]
  if (permission === 'needed') return 'needs-permission'
  // Links need the first scan, to tell which files exist.
  const tree = trees.getTree(workspaceId.value)
  if (!permission || (tree.lastScanned === null && !tree.error)) return 'waiting'
  return 'can-open'
})

watch(
  [workspaceId, path, state],
  () => {
    if (state.value === 'can-open') viewer.openFile(workspace.value!, path.value)
    else if (state.value === 'waiting') viewer.hold(workspaceId.value, path.value, 'loading')
    else if (state.value === 'needs-permission') viewer.hold(workspaceId.value, path.value, 'needs-permission')
    else viewer.hold(workspaceId.value, path.value, 'error', 'This folder is no longer in the sidebar.')
  },
  { immediate: true }
)

useLiveRefresh(() => viewer.checkForChanges())
</script>

<template>
  <DocumentView>
    <template #needs-permission="{ buttonClass }">
      <template v-if="workspace">
        <p>Your browser needs permission to read “{{ workspace.name }}” again.</p>
        <button :class="buttonClass" @click="connect(workspace, { ask: true })">
          Reconnect to {{ workspace.name }}
        </button>
      </template>
    </template>
  </DocumentView>
</template>
