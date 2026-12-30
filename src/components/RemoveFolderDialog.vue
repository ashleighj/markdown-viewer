<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useFileTreeStore } from '../stores/fileTreeStore'
import { useUiStore } from '../stores/uiStore'
import { useViewerStore } from '../stores/viewerStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import ModalDialog from './ModalDialog.vue'

const router = useRouter()
const trees = useFileTreeStore()
const ui = useUiStore()
const viewer = useViewerStore()
const workspaces = useWorkspaceStore()

const workspace = computed(() => workspaces.workspaces.find((w) => w.id === ui.removing))

async function remove() {
  const id = workspace.value!.id
  ui.removing = null
  try {
    await workspaces.removeWorkspace(id)
  } catch {
    ui.notice = 'This folder could not be removed.'
    return
  }
  trees.remove(id)
  if (viewer.activeWorkspaceId === id) router.push('/')
}
</script>

<template>
  <ModalDialog v-if="workspace" :title="`Remove “${workspace.name}”?`" @close="ui.removing = null">
    <p class="text-sm">
      This takes the folder out of the sidebar, along with its name and ignore rules here. The files on your computer
      are not changed.
    </p>
    <div class="flex justify-end gap-2 pt-2">
      <button class="px-3 py-1.5 text-sm bg-gray-100 rounded-md hover:bg-gray-200" @click="ui.removing = null">
        Cancel
      </button>
      <button class="px-3 py-1.5 text-sm text-on-accent bg-red-700 rounded-md hover:bg-red-800" @click="remove">
        Remove
      </button>
    </div>
  </ModalDialog>
</template>
