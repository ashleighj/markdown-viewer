import { useFileTreeStore } from '../stores/fileTreeStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import type { Workspace } from '../types'

/**
 * Starts reading a folder if the browser allows it. With `ask`, shows the browser's
 * permission prompt when needed, which only works from a click.
 */
export function useConnect() {
  const workspaces = useWorkspaceStore()
  const trees = useFileTreeStore()

  return async function connect(ws: Workspace, { ask = false } = {}): Promise<void> {
    if (await workspaces.checkPermission(ws, ask)) await trees.start(ws.id)
  }
}
