<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRecentUrlsStore } from '../stores/recentUrlsStore'
import { useAddFolder } from '../composables/useAddFolder'
import { useOpenDocument } from '../composables/useOpenDocument'
import { useUiStore } from '../stores/uiStore'
import { useViewerStore } from '../stores/viewerStore'
import { useFileSystem } from '../composables/useFileSystem'

const openDocument = useOpenDocument()
const recentUrls = useRecentUrlsStore()
const ui = useUiStore()
const addFolder = useAddFolder()
const { isSupported } = useFileSystem()

const urlInput = ref('')

useViewerStore().clear()

onMounted(async () => {
  await recentUrls.load()
})

function openUrl() {
  const url = urlInput.value.trim()
  if (url) openDocument.openUrl(url)
}

async function forget(url: string) {
  try {
    await recentUrls.remove(url)
  } catch {
    ui.notice = 'This address could not be removed.'
  }
}

function displayHost(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}
</script>

<template>
  <div class="flex-1 flex items-center justify-center overflow-y-auto">
    <div class="text-center max-w-md px-6">
      <div class="text-5xl mb-4" aria-hidden="true">📖</div>
      <h1 class="text-2xl font-bold text-gray-800 mb-2">Markdown Viewer</h1>
      <p class="text-gray-500 mb-6">
        Browse markdown from a local folder, or open one from a URL.
      </p>

      <div v-if="!isSupported()" class="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
        <p class="text-sm text-amber-800">
          Local folders require the File System Access API, which is only available in
          <strong>Chromium-based browsers</strong> (Chrome, Edge, Arc, Brave). Opening URLs works in any browser.
        </p>
      </div>

      <div class="flex gap-2 justify-center">
        <button
          v-if="isSupported()"
          @click="addFolder"
          class="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-on-accent rounded-lg font-medium hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-blue-500 focus-visible:outline-offset-2 transition-colors"
        >
          <span class="text-xl leading-none">+</span>
          Add Folder
        </button>
      </div>

      <div class="mt-6">
        <form @submit.prevent="openUrl" class="flex gap-2">
          <input
            v-model="urlInput"
            type="url"
            aria-label="Address"
            placeholder="https://github.com/owner/repo/blob/main/README.md"
            class="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-md focus-visible:outline-2 focus-visible:outline-blue-500"
          >
          <button
            type="submit"
            :disabled="!urlInput.trim()"
            class="px-4 py-2 text-sm font-medium text-white bg-gray-800 rounded-md hover:bg-gray-900 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Open
          </button>
        </form>
        <p class="mt-2 text-xs text-gray-500 text-left">
          GitHub blob and gist URLs are auto-converted to raw.
        </p>
      </div>

      <div v-if="recentUrls.urls.length > 0" class="mt-8 text-left">
        <h2 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Recent URLs</h2>
        <ul class="space-y-1">
          <li v-for="u in recentUrls.urls" :key="u.url" class="flex items-center">
            <button
              @click="openDocument.openUrl(u.url)"
              class="flex-1 min-w-0 text-left flex items-baseline gap-2 px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50 rounded group"
            >
              <span class="text-xs text-gray-500 shrink-0">{{ displayHost(u.url) }}</span>
              <span class="truncate text-gray-600 group-hover:text-gray-900">{{ u.url }}</span>
            </button>
            <button
              :aria-label="`Remove ${u.url}`"
              title="Remove"
              class="px-2 text-xs text-gray-500 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-blue-500"
              @click="forget(u.url)"
            >
              ✕
            </button>
          </li>
        </ul>
      </div>

      <p class="mt-8 text-xs text-gray-500">
        Press <kbd class="px-1.5 py-0.5 bg-gray-100 border border-gray-300 rounded text-gray-500">?</kbd> for keyboard shortcuts
      </p>
    </div>
  </div>
</template>
