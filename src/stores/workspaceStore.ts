import { defineStore } from 'pinia'
import { ref, toRaw } from 'vue'
import { get, set, del, keys } from 'idb-keyval'
import type { Workspace } from '../types'

const WS_PREFIX = 'workspace:'
const DEFAULT_IGNORE = ['**/node_modules/**', '**/.git/**']

export const useWorkspaceStore = defineStore('workspace', () => {
  const workspaces = ref<Workspace[]>([])
  const loaded = ref(false)
  // Whether each folder can be read. Missing until it has been checked.
  const permissions = ref<Record<string, 'granted' | 'needed'>>({})

  async function loadWorkspaces() {
    try {
      const allKeys = await keys()
      const wsKeys = allKeys.filter(k => typeof k === 'string' && k.startsWith(WS_PREFIX))
      const loaded: Workspace[] = []
      for (const key of wsKeys) {
        const ws = await get<Workspace>(key)
        if (ws) loaded.push(await upgrade(ws))
      }
      loaded.sort((a, b) => a.addedAt.localeCompare(b.addedAt))
      workspaces.value = loaded
    } finally {
      loaded.value = true
    }
  }

  /** The first default only covered node_modules at the top of a folder. */
  async function upgrade(ws: Workspace): Promise<Workspace> {
    if (!ws.ignorePatterns.includes('node_modules/**')) return ws
    const kept = ws.ignorePatterns.filter((p) => p !== 'node_modules/**')
    const next = { ...ws, ignorePatterns: [...new Set([...DEFAULT_IGNORE, ...kept])] }
    await set(WS_PREFIX + ws.id, next).catch(() => {}) // tried again next time
    return next
  }

  /** Returns the existing entry if this folder has been added before. */
  async function addWorkspace(handle: FileSystemDirectoryHandle): Promise<Workspace> {
    for (const ws of workspaces.value) {
      if (await ws.directoryHandle.isSameEntry(handle).catch(() => false)) return ws
    }
    const ws: Workspace = {
      id: crypto.randomUUID(),
      name: handle.name,
      directoryHandle: handle,
      ignorePatterns: DEFAULT_IGNORE,
      addedAt: new Date().toISOString(),
    }
    await set(WS_PREFIX + ws.id, ws)
    workspaces.value.push(ws)
    return workspaces.value.at(-1)!
  }

  async function removeWorkspace(id: string) {
    await del(WS_PREFIX + id)
    workspaces.value = workspaces.value.filter(w => w.id !== id)
  }

  // Saves before updating the screen, so a failed save never looks successful.
  // IndexedDB cannot copy Vue's proxies, so everything stored must be plain.
  async function update(id: string, changes: Partial<Pick<Workspace, 'name' | 'ignorePatterns'>>) {
    const ws = workspaces.value.find(w => w.id === id)
    if (!ws) return
    const next = { ...toRaw(ws), ...changes }
    next.ignorePatterns = [...next.ignorePatterns]
    await set(WS_PREFIX + id, next)
    ws.name = next.name
    ws.ignorePatterns = next.ignorePatterns
  }

  const renameWorkspace = (id: string, name: string) => update(id, { name })
  const updateIgnorePatterns = (id: string, ignorePatterns: string[]) => update(id, { ignorePatterns })

  /** Chrome only shows its permission prompt after a click, so only ask from one. */
  async function checkPermission(ws: Workspace, ask = false): Promise<boolean> {
    let answer: PermissionState = 'prompt'
    try {
      answer = await ws.directoryHandle.queryPermission({ mode: 'read' })
      if (answer !== 'granted' && ask) {
        answer = await ws.directoryHandle.requestPermission({ mode: 'read' })
      }
    } catch {
      // treat it as not granted
    }
    const granted = answer === 'granted'
    permissions.value[ws.id] = granted ? 'granted' : 'needed'
    return granted
  }

  function permissionLost(id: string) {
    permissions.value[id] = 'needed'
  }

  return {
    workspaces,
    loaded,
    permissions,
    loadWorkspaces,
    addWorkspace,
    removeWorkspace,
    renameWorkspace,
    updateIgnorePatterns,
    checkPermission,
    permissionLost,
  }
})
