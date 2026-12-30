<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRecentUrlsStore } from '../stores/recentUrlsStore'
import { useUiStore } from '../stores/uiStore'
import { useViewerStore } from '../stores/viewerStore'
import DocumentView from '../components/DocumentView.vue'

const route = useRoute()
const router = useRouter()
const viewer = useViewerStore()
const recentUrls = useRecentUrlsStore()
const ui = useUiStore()

const url = computed(() => (typeof route.query.u === 'string' ? route.query.u : ''))

watch(
  url,
  async (u) => {
    if (!u) {
      // Also runs while leaving for another page, which has no ?u= either.
      if (route.name === 'url') router.replace('/')
      return
    }
    if (!(await viewer.openUrl(u))) return
    try {
      await recentUrls.add(u)
    } catch {
      ui.notice = 'This page could not be added to your recent URLs.'
    }
  },
  { immediate: true }
)
</script>

<template>
  <DocumentView />
</template>
