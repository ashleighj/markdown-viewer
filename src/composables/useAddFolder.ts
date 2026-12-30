import { useRouter } from 'vue-router'
import { useUiStore } from '../stores/uiStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useConnect } from './useConnect'
import { useFileSystem } from './useFileSystem'

/** Lets the person pick a folder, then opens it. A folder already added is not added twice. */
export function useAddFolder() {
  const router = useRouter()
  const ui = useUiStore()
  const workspaces = useWorkspaceStore()
  const connect = useConnect()
  const { isSupported, pickDirectory } = useFileSystem()

  return async function addFolder() {
    if (!isSupported()) {
      ui.notice = 'This browser cannot open local folders. Use Chrome, Edge, Arc or Brave.'
      return
    }
    try {
      const handle = await pickDirectory()
      if (!handle) return
      const ws = await workspaces.addWorkspace(handle)
      await connect(ws)
      router.push({ name: 'workspace', params: { workspaceId: ws.id } })
    } catch {
      ui.notice = 'This folder could not be added.'
    }
  }
}
