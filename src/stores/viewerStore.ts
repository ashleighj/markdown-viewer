import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useUrlFetch } from '../composables/useUrlFetch'

export const useViewerStore = defineStore('viewer', () => {
  const activeWorkspaceId = ref<string | null>(null)
  const activeFilePath = ref<string | null>(null)
  const sourceUrl = ref<string | null>(null)
  const content = ref<string>('')
  const renderVersion = ref(0) // goes up when the document on screen changes
  const loading = ref(false)
  const error = ref<string | null>(null)
  const fileSize = ref(0)
  const showLargeFileWarning = ref(false)

  const FILE_SIZE_WARN = 500 * 1024 // 500KB

  async function openFile(handle: FileSystemFileHandle, filePath: string) {
    loading.value = true
    error.value = null
    showLargeFileWarning.value = false
    sourceUrl.value = null
    try {
      const file = await handle.getFile()
      fileSize.value = file.size
      if (file.size > FILE_SIZE_WARN) {
        showLargeFileWarning.value = true
        loading.value = false
        return
      }
      content.value = await file.text()
    } catch (e: any) {
      error.value = e.message || 'Failed to read file'
      content.value = ''
    } finally {
      loading.value = false
    }
    activeFilePath.value = filePath
  }

  async function forceOpenLargeFile(handle: FileSystemFileHandle, filePath: string) {
    loading.value = true
    showLargeFileWarning.value = false
    try {
      const file = await handle.getFile()
      content.value = await file.text()
    } catch (e: any) {
      error.value = e.message || 'Failed to read file'
      content.value = ''
    } finally {
      loading.value = false
    }
    activeFilePath.value = filePath
  }

  async function openUrl(url: string) {
    loading.value = true
    error.value = null
    showLargeFileWarning.value = false
    activeWorkspaceId.value = null
    try {
      const { fetchMarkdown } = useUrlFetch()
      const { text, resolvedUrl, displayUrl } = await fetchMarkdown(url)
      content.value = text
      sourceUrl.value = resolvedUrl
      activeFilePath.value = displayUrl
      fileSize.value = text.length
    } catch (e: any) {
      error.value = e.message || 'Failed to fetch URL'
      content.value = ''
      sourceUrl.value = null
    } finally {
      loading.value = false
    }
  }

  function clearContent() {
    content.value = ''
    activeFilePath.value = null
    sourceUrl.value = null
    error.value = null
    showLargeFileWarning.value = false
  }

  // Update browser tab title
  watch(activeFilePath, (path) => {
    if (path) {
      const fileName = path.split('/').pop() || path
      document.title = `${fileName} — Markdown Viewer`
    } else {
      document.title = 'Markdown Viewer'
    }
  })

  return {
    activeWorkspaceId,
    activeFilePath,
    sourceUrl,
    content,
    renderVersion,
    loading,
    error,
    fileSize,
    showLargeFileWarning,
    openFile,
    forceOpenLargeFile,
    openUrl,
    clearContent,
  }
})
