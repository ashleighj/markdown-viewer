import { onMounted, onUnmounted } from 'vue'
import { useUiStore } from '../stores/uiStore'
import { matches, SHORTCUTS } from './shortcuts'

export function isTyping(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
}

export function useKeyboardShortcuts() {
  const ui = useUiStore()

  function onKeydown(e: KeyboardEvent) {
    if (e.defaultPrevented || ui.dialogOpen) return
    const shortcut = SHORTCUTS.find((s) => matches(s, e))
    if (!shortcut || (!shortcut.mod && isTyping(e))) return
    e.preventDefault()
    shortcut.run(ui)
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onUnmounted(() => window.removeEventListener('keydown', onKeydown))
}
