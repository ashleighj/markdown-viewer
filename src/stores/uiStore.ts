import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

export const SIDEBAR = { min: 180, max: 600, default: 260 }

const clampSidebar = (px: number) =>
  Math.round(Math.min(SIDEBAR.max, Math.max(SIDEBAR.min, px || SIDEBAR.default)))

export const useUiStore = defineStore('ui', () => {
  const sidebarVisible = ref(true)
  const sidebarWidth = ref(clampSidebar(Number(localStorage.getItem('sidebarWidth'))))
  const tocVisible = ref(localStorage.getItem('tocVisible') !== 'false')
  const showShortcutOverlay = ref(false)
  const showOpenUrlDialog = ref(false)
  const showIgnoredFiles = ref(false)
  const ignoreSettingsFor = ref<string | null>(null) // workspace id
  const notice = ref<string | null>(null)

  watch(sidebarWidth, (v) => localStorage.setItem('sidebarWidth', String(v)))
  watch(tocVisible, (v) => localStorage.setItem('tocVisible', String(v)))

  function setSidebarWidth(px: number) { sidebarWidth.value = clampSidebar(px) }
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
    setSidebarWidth,
    toggleSidebar,
    toggleToc,
    toggleShortcutOverlay,
    toggleOpenUrlDialog,
    toggleIgnoredFiles,
  }
})
