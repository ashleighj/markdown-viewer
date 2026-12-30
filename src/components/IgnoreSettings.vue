<script setup lang="ts">
import { ref } from 'vue'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { parseIgnoreRule } from '../composables/useIgnore'
import ModalDialog from './ModalDialog.vue'
import type { Workspace } from '../types'

const props = defineProps<{ workspace: Workspace }>()
const emit = defineEmits<{ close: [] }>()
const workspaceStore = useWorkspaceStore()

const patterns = ref([...props.workspace.ignorePatterns])
const newPattern = ref('')
const error = ref('')

function add(): boolean {
  try {
    const rule = parseIgnoreRule(newPattern.value)
    if (!patterns.value.includes(rule)) patterns.value.push(rule)
  } catch (e) {
    error.value = (e as Error).message
    return false
  }
  newPattern.value = ''
  error.value = ''
  return true
}

function remove(index: number) {
  patterns.value.splice(index, 1)
}

async function save() {
  // Include a rule that was typed but not added.
  if (newPattern.value.trim() && !add()) return
  try {
    await workspaceStore.updateIgnorePatterns(props.workspace.id, patterns.value)
  } catch {
    error.value = 'The rules could not be saved.'
    return
  }
  emit('close')
}
</script>

<template>
  <ModalDialog :title="`Ignore rules for ${workspace.name}`" @close="emit('close')">
    <p v-if="patterns.length === 0" class="text-sm text-gray-500">No rules. All files are shown.</p>
    <ul v-else class="space-y-1 max-h-60 overflow-y-auto thin-scrollbar">
      <li
        v-for="(pattern, idx) in patterns"
        :key="pattern"
        class="flex items-center gap-2 text-sm"
      >
        <code class="flex-1 px-2 py-1 bg-gray-100 rounded text-xs font-mono break-all">{{ pattern }}</code>
        <button
          @click="remove(idx)"
          :aria-label="`Remove ${pattern}`"
          class="px-1 text-red-600 hover:text-red-600 text-xs"
        >
          ✕
        </button>
      </li>
    </ul>

    <form class="flex gap-2" @submit.prevent="add">
      <input
        autofocus
        v-model="newPattern"
        aria-label="New rule"
        placeholder="e.g. drafts/ or **/draft-*"
        class="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-md focus-visible:outline-2 focus-visible:outline-blue-500"
      >
      <button
        type="submit"
        class="px-3 py-1.5 text-sm bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
      >
        Add
      </button>
    </form>
    <p v-if="error" role="alert" class="text-sm text-red-600">{{ error }}</p>

    <div class="flex gap-2 justify-end pt-2">
      <button
        @click="emit('close')"
        class="px-3 py-1.5 text-sm text-gray-600 bg-gray-100 rounded-md hover:bg-gray-200"
      >
        Cancel
      </button>
      <button
        @click="save"
        class="px-3 py-1.5 text-sm bg-blue-600 text-on-accent rounded-md hover:bg-blue-700"
      >
        Save
      </button>
    </div>
  </ModalDialog>
</template>
