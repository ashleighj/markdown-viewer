import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

export const SIDEBAR = { min: 180, max: 600, default: 260 }

const clampSidebar = (px: number) =>
  Math.round(Math.min(SIDEBAR.max, Math.max(SIDEBAR.min, px || SIDEBAR.default)))

export const useUiStore = defineStore('ui', () => {
  const sidebarVisible = ref(localStorage.getItem('sidebarVisible') !== 'false')
  const sidebarWidth = ref(clampSidebar(Number(localStorage.getItem('sidebarWidth'))))
  const tocVisible = ref(localStorage.getItem('tocVisible') !== 'false')
  const showShortcutOverlay = ref(false)
  const showOpenUrlDialog = ref(false)
  const showIgnoredFiles = ref(false)
  const ignoreSettingsFor = ref<string | null>(null) // workspace id
  const removing = ref<string | null>(null) // workspace id, waiting for a yes
  const notice = ref<string | null>(null)
  const dialogOpen = computed(() =>
    showShortcutOverlay.value || showOpenUrlDialog.value || !!ignoreSettingsFor.value || !!removing.value
  )

  watch(sidebarVisible, (v) => localStorage.setItem('sidebarVisible', String(v)))
  watch(sidebarWidth, (v) => localStorage.setItem('sidebarWidth', String(v)))
  watch(tocVisible, (v) => localStorage.setItem('tocVisible', String(v)))

  function setSidebarWidth(px: number) { sidebarWidth.value = clampSidebar(px) }
  function toggleSidebar() { sidebarVisible.value = !sidebarVisible.value }
  function toggleToc() { tocVisible.value = !tocVisible.value }
  function toggleIgnoredFiles() { showIgnoredFiles.value = !showIgnoredFiles.value }

  return {
    sidebarVisible,
    sidebarWidth,
    tocVisible,
    showShortcutOverlay,
    showOpenUrlDialog,
    showIgnoredFiles,
    ignoreSettingsFor,
    removing,
    dialogOpen,
    notice,
    setSidebarWidth,
    toggleSidebar,
    toggleToc,
    toggleIgnoredFiles,
  }
})
