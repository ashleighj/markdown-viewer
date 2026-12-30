import { useFileTreeStore } from '../stores/fileTreeStore'
import { useSearchStore } from '../stores/searchStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import type { Workspace } from '../types'

/**
 * Starts reading a folder if Chrome allows it. With `ask`, shows Chrome's permission
 * prompt when needed, which only works from a click.
 */
export function useConnect() {
  const workspaces = useWorkspaceStore()
  const trees = useFileTreeStore()
  const search = useSearchStore()

  return async function connect(ws: Workspace, { ask = false } = {}): Promise<boolean> {
    if (!(await workspaces.checkPermission(ws, ask))) return false
    await trees.scanDirectory(ws.id, ws.directoryHandle)
    trees.startPolling(ws.id, ws.directoryHandle)
    await search.buildIndex()
    return true
  }
}
