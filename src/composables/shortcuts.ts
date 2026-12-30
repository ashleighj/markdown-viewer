import { nextTick } from 'vue'
import type { useUiStore } from '../stores/uiStore'

type Ui = ReturnType<typeof useUiStore>

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

interface Shortcut {
  key: string
  mod?: boolean // ⌘ on a Mac, Ctrl elsewhere
  shift?: boolean
  label: string
  run: (ui: Ui) => void
}

/** Works everywhere in the app. The help lists the same shortcuts. */
export const SHORTCUTS: Shortcut[] = [
  { key: 'k', mod: true, label: 'Search', run: (ui) => focusInSidebar(ui, '[data-search-input]') },
  { key: 'o', label: 'Open a URL', run: (ui) => { ui.showOpenUrlDialog = true } },
  { key: 'b', mod: true, label: 'Show or hide the sidebar', run: (ui) => ui.toggleSidebar() },
  { key: '\\', mod: true, label: 'Show or hide the contents', run: (ui) => ui.toggleToc() },
  { key: 'e', mod: true, shift: true, label: 'Go to the files', run: (ui) => focusInSidebar(ui, '[role=treeitem][tabindex="0"]') },
  { key: '?', label: 'Show this help', run: (ui) => { ui.showShortcutOverlay = true } },
]

/** Handled where they apply, and listed here for the help. */
export const LOCAL_SHORTCUTS = [
  {
    title: 'In the files',
    items: [
      { keys: ['↑', '↓'], label: 'Move' },
      { keys: ['→', '←'], label: 'Open or close a folder' },
      { keys: ['Enter'], label: 'Open' },
      { keys: ['Shift', 'F10'], label: 'Rename, remove or ignore' },
    ],
  },
  {
    title: 'In slides',
    items: [
      { keys: ['→', '←'], label: 'Next or previous slide' },
      { keys: ['Home', 'End'], label: 'First or last slide' },
      { keys: ['F'], label: 'Fullscreen' },
    ],
  },
]

export function keysOf({ key, mod, shift }: Shortcut): string[] {
  return [
    ...(mod ? [isMac ? '⌘' : 'Ctrl'] : []),
    ...(shift ? [isMac ? '⇧' : 'Shift'] : []),
    key.toUpperCase(),
  ]
}

export function matches(shortcut: Shortcut, e: KeyboardEvent): boolean {
  if (e.altKey) return false
  if (e.key.toLowerCase() !== shortcut.key) return false
  if ((e.metaKey || e.ctrlKey) !== !!shortcut.mod) return false
  // Keys such as ? need Shift on some keyboards and not on others.
  return shortcut.key === '?' || e.shiftKey === !!shortcut.shift
}

async function focusInSidebar(ui: Ui, selector: string) {
  ui.sidebarVisible = true
  await nextTick()
  const el = document.querySelector<HTMLElement>(selector)
  el?.focus()
  if (el instanceof HTMLInputElement) el.select()
}
