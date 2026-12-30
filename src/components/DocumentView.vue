<script setup lang="ts">
import { computed, ref } from 'vue'
import { useViewerStore } from '../stores/viewerStore'
import { isMarpDocument } from '../composables/marpDetect'
import BreadcrumbBar from './BreadcrumbBar.vue'
import MarkdownRenderer from './MarkdownRenderer.vue'
import TocPanel from './TocPanel.vue'

// The open document, or the reason there is nothing to show.

const viewer = useViewerStore()
const renderer = ref<InstanceType<typeof MarkdownRenderer> | null>(null)
const contentEl = computed(() => renderer.value?.contentEl ?? null)
const isMarp = computed(() => isMarpDocument(viewer.content))
const sizeInKb = computed(() => (viewer.size / 1024).toFixed(0))

const buttonClass = 'px-4 py-2 text-sm bg-blue-600 text-on-accent rounded hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500'
</script>

<template>
  <div class="flex flex-1 overflow-hidden">
    <div class="flex-1 flex flex-col overflow-hidden">
      <BreadcrumbBar />

      <p
        v-if="viewer.missing"
        role="status"
        class="px-6 py-2 text-sm text-amber-800 bg-amber-50 border-b border-amber-200"
      >
        This file has been moved or deleted. You are seeing the last version.
      </p>

      <div
        class="flex-1 focus-visible:outline-2 focus-visible:outline-blue-500 focus-visible:outline-offset-[-2px]"
        :tabindex="isMarp ? undefined : 0"
        :class="isMarp ? 'overflow-hidden p-4' : 'overflow-y-auto p-6'">
        <MarkdownRenderer v-if="viewer.status === 'ready'" :key="viewer.loadId" ref="renderer" />

        <div v-else class="flex items-center justify-center h-full">
          <div v-if="viewer.status === 'loading'" class="text-gray-500 animate-pulse">Loading…</div>

          <div v-else class="text-center max-w-md space-y-3 text-sm text-gray-600">
            <template v-if="viewer.status === 'too-large'">
              <p>This file is {{ sizeInKb }} KB, which may be slow to render.</p>
              <button :class="buttonClass" @click="viewer.openAnyway()">Render anyway</button>
            </template>

            <template v-else-if="viewer.status === 'web-page'">
              <p>This address is a web page, not a markdown file.</p>
              <p class="text-gray-500">
                Look for a “Raw” link on the page, or, on GitHub, open the file and copy its address.
              </p>
              <button :class="buttonClass" @click="viewer.openAnyway()">Render anyway</button>
            </template>

            <slot v-else-if="viewer.status === 'needs-permission'" name="needs-permission" :button-class="buttonClass" />

            <template v-else-if="viewer.status === 'error'">
              <p>{{ viewer.error }}</p>
              <p v-if="viewer.sourceUrl" class="text-xs text-gray-500 break-all">{{ viewer.sourceUrl }}</p>
            </template>
          </div>
        </div>
      </div>
    </div>

    <TocPanel :content-ref="contentEl" />
  </div>
</template>
