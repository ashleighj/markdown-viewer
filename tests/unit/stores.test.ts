import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { clear, get, keys, set } from 'idb-keyval'
import { useWorkspaceStore } from '../../src/stores/workspaceStore'
import { useRecentUrlsStore } from '../../src/stores/recentUrlsStore'
import type { Workspace } from '../../src/types'

// Only the name is stored here. The browser tests use real directory handles.
const folder = { name: 'notes' } as FileSystemDirectoryHandle
const DEFAULTS = ['**/node_modules/**', '**/.git/**']

beforeEach(async () => {
  setActivePinia(createPinia())
  await clear()
})

describe('workspace store', () => {
  it('saves a new folder and loads it again', async () => {
    const ws = await useWorkspaceStore().addWorkspace(folder)
    setActivePinia(createPinia())
    const reloaded = useWorkspaceStore()
    await reloaded.loadWorkspaces()
    expect(reloaded.workspaces.map((w) => w.id)).toEqual([ws.id])
  })

  it('replaces the old default rule and keeps the others', async () => {
    const old = { id: '1', name: 'x', directoryHandle: folder, addedAt: '1', ignorePatterns: ['node_modules/**', 'drafts/**'] }
    await set('workspace:1', old)
    const store = useWorkspaceStore()
    await store.loadWorkspaces()
    expect(store.workspaces[0].ignorePatterns).toEqual([...DEFAULTS, 'drafts/**'])
    expect((await get<Workspace>('workspace:1'))?.ignorePatterns).toEqual([...DEFAULTS, 'drafts/**'])
  })

  it('removes a folder from storage', async () => {
    const store = useWorkspaceStore()
    const ws = await store.addWorkspace(folder)
    await store.removeWorkspace(ws.id)
    expect(await keys()).toEqual([])
  })

  it('saves a rename', async () => {
    const store = useWorkspaceStore()
    const ws = await store.addWorkspace(folder)
    await store.renameWorkspace(ws.id, 'journal')
    expect((await get<Workspace>(`workspace:${ws.id}`))?.name).toBe('journal')
  })

  it('saves ignore patterns', async () => {
    const store = useWorkspaceStore()
    const ws = await store.addWorkspace(folder)
    await store.updateIgnorePatterns(ws.id, ['drafts/**'])
    expect((await get<Workspace>(`workspace:${ws.id}`))?.ignorePatterns).toEqual(['drafts/**'])
  })
})

describe('recent URLs store', () => {
  it('saves a recent URL', async () => {
    await useRecentUrlsStore().add('https://example.test/a.md')
    expect(await get('recent-urls')).toHaveLength(1)
  })
})
