<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'
import { useUiStore } from '../stores/uiStore'
import { useOpenDocument } from '../composables/useOpenDocument'

const { openUrl } = useOpenDocument()
const ui = useUiStore()
const input = ref('')
const inputEl = ref<HTMLInputElement | null>(null)

watch(
  () => ui.showOpenUrlDialog,
  async (open) => {
    if (open) {
      input.value = ''
      await nextTick()
      inputEl.value?.focus()
    }
  }
)

function submit() {
  const url = input.value.trim()
  if (!url) return
  ui.showOpenUrlDialog = false
  openUrl(url)
}

function close() {
  ui.showOpenUrlDialog = false
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="ui.showOpenUrlDialog"
      class="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-32"
      @click.self="close"
      @keydown.escape="close"
    >
      <div class="bg-white rounded-xl shadow-2xl p-6 w-[32rem] max-w-[90vw]">
        <h2 class="text-lg font-semibold text-gray-800 mb-3">Open URL</h2>
        <form @submit.prevent="submit">
          <input
            ref="inputEl"
            v-model="input"
            type="url"
            placeholder="https://github.com/owner/repo/blob/main/README.md"
            class="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus-visible:outline-2 focus-visible:outline-blue-500"
          >
          <p class="mt-2 text-xs text-gray-400">
            Paste any URL to a raw markdown file. GitHub blob and gist URLs are auto-converted.
          </p>
          <div class="mt-4 flex justify-end gap-2">
            <button
              type="button"
              @click="close"
              class="px-3 py-1.5 text-sm text-gray-600 bg-gray-100 rounded-md hover:bg-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="!input.trim()"
              class="px-3 py-1.5 text-sm text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Open
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
