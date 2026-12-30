import { nextTick } from 'vue'
import { useFileTreeStore } from '../stores/fileTreeStore'
import { useUiStore } from '../stores/uiStore'

/** Shows a file or folder in the sidebar and moves focus to it. An empty path is the top folder. */
export function useReveal() {
  const trees = useFileTreeStore()
  const ui = useUiStore()

  return async function reveal(workspaceId: string, path: string) {
    trees.openTo(workspaceId, path)
    ui.sidebarVisible = true
    await nextTick()
    document.querySelector<HTMLElement>(`[data-item="${CSS.escape(`${workspaceId}/${path}`)}"]`)?.focus()
  }
}
