<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { MAX_RESULTS, useSearchStore } from '../stores/searchStore'
import { useOpenDocument } from '../composables/useOpenDocument'
import type { SearchResult } from '../types'

const { openFile } = useOpenDocument()
const searchStore = useSearchStore()
const input = ref(searchStore.query)
const selected = ref(0)
const listEl = ref<HTMLElement | null>(null)

watch(() => searchStore.query, () => { selected.value = 0 })

function clear() {
  input.value = ''
  searchStore.clear()
}

async function move(by: number) {
  const last = searchStore.results.length - 1
  selected.value = Math.max(0, Math.min(last, selected.value + by))
  await nextTick()
  listEl.value?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
}

function openSelected() {
  const result = searchStore.results[selected.value]
  if (result) open(result)
}

function open(result: SearchResult, line = result.matches[0]?.line) {
  openFile(result.workspaceId, result.filePath, line)
  clear()
}

/** Splits text around each match: every second piece is a match. */
function pieces(text: string): string[] {
  const query = searchStore.query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return query ? text.split(new RegExp(`(${query})`, 'gi')) : [text]
}

/** Trims a line so that its first match can be seen. */
function snippet(text: string): string[] {
  const all = pieces(text.trim())
  if (all.length > 1 && all[0].length > 30) all[0] = `…${all[0].slice(-25)}`
  const last = all.length - 1
  all[last] = all[last].slice(0, 200)
  return all
}
</script>

<template>
  <div class="relative">
    <input
      v-model="input"
      data-search-input
      type="text"
      aria-label="Search files"
      placeholder="Search files..."
      class="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
      @focus="searchStore.updateIndex()"
      @input="searchStore.search(input)"
      @keydown.escape="clear"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter="openSelected"
    >
    <button
      v-if="input"
      aria-label="Clear search"
      class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-600 text-xs"
      @click="clear"
    >
      ✕
    </button>
  </div>

  <div v-if="searchStore.active" class="mt-2">
    <div
      v-if="searchStore.results.length > 0"
      ref="listEl"
      role="listbox"
      aria-label="Search results"
      class="space-y-1 max-h-80 overflow-y-auto thin-scrollbar"
    >
      <div
        v-for="(result, idx) in searchStore.results"
        :key="`${result.workspaceId}:${result.filePath}`"
        role="option"
        :aria-selected="idx === selected"
        class="rounded px-2 py-1.5 cursor-pointer text-xs"
        :class="idx === selected ? 'bg-blue-100' : 'hover:bg-gray-100'"
        @click="open(result)"
      >
        <div class="font-medium text-gray-700 break-all">
          <template v-for="(piece, i) in pieces(result.filePath)" :key="i">
            <mark v-if="i % 2" class="bg-yellow-200 rounded">{{ piece }}</mark>
            <template v-else>{{ piece }}</template>
          </template>
        </div>
        <div class="text-gray-600 text-[11px]">{{ result.workspaceName }}</div>
        <div
          v-for="match in result.matches"
          :key="match.line"
          class="text-gray-600 truncate mt-0.5 hover:text-gray-900"
          :title="`Line ${match.line}`"
          @click.stop="open(result, match.line)"
        >
          <template v-for="(piece, i) in snippet(match.text)" :key="i">
            <mark v-if="i % 2" class="bg-yellow-200 rounded">{{ piece }}</mark>
            <template v-else>{{ piece }}</template>
          </template>
        </div>
      </div>
    </div>

    <div class="text-xs text-gray-500 px-1 mt-1" aria-live="polite">
      <template v-if="searchStore.searching">Searching…</template>
      <template v-else-if="searchStore.indexing && searchStore.total === 0">Reading files…</template>
      <template v-else-if="searchStore.total === 0">No results. Ignored files are not searched.</template>
      <template v-else-if="searchStore.total > MAX_RESULTS">First {{ MAX_RESULTS }} of {{ searchStore.total }} results</template>
      <template v-else>{{ searchStore.total }} result{{ searchStore.total === 1 ? '' : 's' }}</template>
    </div>
  </div>
</template>
