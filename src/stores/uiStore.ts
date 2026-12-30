import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

export const useUiStore = defineStore('ui', () => {
  const sidebarVisible = ref(true)
  const sidebarWidth = ref(parseInt(localStorage.getItem('sidebarWidth') || '260'))
  const tocVisible = ref(localStorage.getItem('tocVisible') !== 'false')
  const showShortcutOverlay = ref(false)
  const showOpenUrlDialog = ref(false)
  const showIgnoredFiles = ref(false)
  const ignoreSettingsFor = ref<string | null>(null) // workspace id
  const notice = ref<string | null>(null)

  watch(sidebarWidth, (v) => localStorage.setItem('sidebarWidth', String(v)))
  watch(tocVisible, (v) => localStorage.setItem('tocVisible', String(v)))

  function toggleSidebar() { sidebarVisible.value = !sidebarVisible.value }
  function toggleToc() { tocVisible.value = !tocVisible.value }
  function toggleShortcutOverlay() { showShortcutOverlay.value = !showShortcutOverlay.value }
  function toggleOpenUrlDialog() { showOpenUrlDialog.value = !showOpenUrlDialog.value }
  function toggleIgnoredFiles() { showIgnoredFiles.value = !showIgnoredFiles.value }

  return {
    sidebarVisible,
    sidebarWidth,
    tocVisible,
    showShortcutOverlay,
    showOpenUrlDialog,
    showIgnoredFiles,
    ignoreSettingsFor,
    notice,
    toggleSidebar,
    toggleToc,
    toggleShortcutOverlay,
    toggleOpenUrlDialog,
    toggleIgnoredFiles,
  }
})
