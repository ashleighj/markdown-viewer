<script setup lang="ts">
import { computed, watch, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useViewerStore } from '../stores/viewerStore'
import { useRecentUrlsStore } from '../stores/recentUrlsStore'
import { useUiStore } from '../stores/uiStore'
import BreadcrumbBar from '../components/BreadcrumbBar.vue'
import MarkdownRenderer from '../components/MarkdownRenderer.vue'
import TocPanel from '../components/TocPanel.vue'
import { isMarpDocument } from '../composables/marpDetect'

const route = useRoute()
const viewerStore = useViewerStore()
const recentUrls = useRecentUrlsStore()
const ui = useUiStore()
const markdownRenderer = ref<InstanceType<typeof MarkdownRenderer> | null>(null)

const url = computed(() => {
  const raw = route.query.u
  if (typeof raw !== 'string') return ''
  return raw
})

const contentRef = computed(() => markdownRenderer.value?.contentEl ?? null)
const isMarp = computed(() => isMarpDocument(viewerStore.content))

watch(
  url,
  async (u) => {
    if (!u) return
    await viewerStore.openUrl(u)
    if (!viewerStore.error) {
      try {
        await recentUrls.add(u)
      } catch {
        ui.notice = 'This page could not be added to your recent URLs.'
      }
    }
  },
  { immediate: true }
)
</script>

<template>
  <div class="flex flex-1 overflow-hidden">
    <div class="flex-1 flex flex-col overflow-hidden">
      <BreadcrumbBar />

      <div
        class="flex-1"
        :class="isMarp ? 'overflow-hidden p-4' : 'overflow-y-auto p-6'"
      >
        <div v-if="viewerStore.loading" class="flex items-center justify-center h-full">
          <div class="text-gray-400 animate-pulse">Fetching...</div>
        </div>

        <div v-else-if="viewerStore.error" class="flex items-center justify-center h-full">
          <div class="text-center max-w-md">
            <div class="text-3xl mb-2">⚠️</div>
            <p class="text-sm text-gray-600 mb-2">{{ viewerStore.error }}</p>
            <p class="text-xs text-gray-400 break-all">{{ url }}</p>
          </div>
        </div>

        <MarkdownRenderer v-else ref="markdownRenderer" />
      </div>
    </div>

    <TocPanel :content-ref="contentRef" />
  </div>
</template>
