<script setup lang="ts">
import { ref, watch } from 'vue'
import { useUiStore } from '../stores/uiStore'
import { useOpenDocument } from '../composables/useOpenDocument'
import ModalDialog from './ModalDialog.vue'

const { openUrl } = useOpenDocument()
const ui = useUiStore()
const input = ref('')

watch(() => ui.showOpenUrlDialog, () => { input.value = '' })

function close() {
  ui.showOpenUrlDialog = false
}

function submit() {
  const url = input.value.trim()
  if (!url) return
  close()
  openUrl(url)
}
</script>

<template>
  <ModalDialog v-if="ui.showOpenUrlDialog" title="Open URL" @close="close">
    <form @submit.prevent="submit">
      <input
        v-model="input"
        type="url"
        aria-label="Address"
        autofocus
        placeholder="https://github.com/owner/repo/blob/main/README.md"
        class="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus-visible:outline-2 focus-visible:outline-blue-500"
      >
      <p class="mt-2 text-xs text-gray-500">
        Any markdown file on the web. Links to files on GitHub and gists work too.
      </p>
      <div class="mt-4 flex justify-end gap-2">
        <button type="button" class="px-3 py-1.5 text-sm text-gray-600 bg-gray-100 rounded-md hover:bg-gray-200" @click="close">
          Cancel
        </button>
        <button
          type="submit"
          :disabled="!input.trim()"
          class="px-3 py-1.5 text-sm text-on-accent bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Open
        </button>
      </div>
    </form>
  </ModalDialog>
</template>
