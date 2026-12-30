import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import type { SearchMatch, SearchResult } from '../types'
import { createLimit } from '../composables/limit'
import { useFileTreeStore } from './fileTreeStore'
import { useWorkspaceStore } from './workspaceStore'

interface IndexEntry {
  stamp: string
  lines: string[]
}

const MATCHES_PER_FILE = 3
export const MAX_RESULTS = 200
const MAX_INDEXED_SIZE = 5 * 1024 * 1024 // larger files are found by name only

const limit = createLimit(16)

export const useSearchStore = defineStore('search', () => {
  const trees = useFileTreeStore()
  const workspaces = useWorkspaceStore()

  const query = ref('')
  const results = shallowRef<SearchResult[]>([])
  const total = ref(0)
  const searching = ref(false) // waiting for the person to stop typing
  const indexing = ref(false)
  const active = computed(() => query.value.trim() !== '')

  let index = new Map<string, IndexEntry>()
  let running = false
  let again = false
  let timer = 0

  const keyOf = (workspaceId: string, path: string) => `${workspaceId}:${path}`

  /** Reads files that are new or have changed. */
  async function updateIndex() {
    if (running) {
      again = true
      return
    }
    running = true
    indexing.value = true
    do {
      again = false
      const next = new Map<string, IndexEntry>()
      const files = workspaces.workspaces.flatMap((ws) =>
        trees.visibleFiles(ws.id).map((file) => ({ key: keyOf(ws.id, file.path), handle: file.handle! }))
      )
      await Promise.all(
        files.map(({ key, handle }) =>
          limit(async () => {
            try {
              const file = await handle.getFile()
              const stamp = `${file.lastModified}:${file.size}`
              const known = index.get(key)
              if (known?.stamp === stamp) next.set(key, known)
              else if (file.size <= MAX_INDEXED_SIZE) {
                next.set(key, { stamp, lines: (await file.text()).split(/\r?\n/) })
              }
            } catch {
              // deleted or unreadable: still found by name until the next scan
            }
          })
        )
      )
      index = next
      if (active.value && !searching.value) run()
    } while (again)
    running = false
    indexing.value = false
  }

  function search(text: string) {
    query.value = text
    clearTimeout(timer)
    if (!active.value) return clear()
    searching.value = true
    timer = window.setTimeout(run, 200)
  }

  function run() {
    searching.value = false
    const wanted = query.value.trim().toLowerCase()
    const byName: SearchResult[] = []
    const byFolder: SearchResult[] = []
    const byText: SearchResult[] = []

    // Goes by the current tree, so ignored and removed files drop out at once.
    for (const ws of workspaces.workspaces) {
      for (const file of trees.visibleFiles(ws.id)) {
        const matches: SearchMatch[] = []
        const lines = index.get(keyOf(ws.id, file.path))?.lines ?? []
        for (let i = 0; i < lines.length && matches.length < MATCHES_PER_FILE; i++) {
          if (lines[i].toLowerCase().includes(wanted)) matches.push({ line: i + 1, text: lines[i] })
        }
        const result = { workspaceId: ws.id, workspaceName: ws.name, filePath: file.path, matches }
        if (file.name.toLowerCase().includes(wanted)) byName.push(result)
        else if (file.path.toLowerCase().includes(wanted)) byFolder.push(result)
        else if (matches.length > 0) byText.push(result)
      }
    }
    const all = [...byName, ...byFolder, ...byText]
    total.value = all.length
    results.value = all.slice(0, MAX_RESULTS)
  }

  function clear() {
    clearTimeout(timer)
    query.value = ''
    results.value = []
    total.value = 0
    searching.value = false
  }

  // The first scan of a folder is indexed straight away. After that, files are only
  // checked while someone is searching, or when they go to the search box.
  watch(
    () => Object.entries(trees.trees).map(([id, tree]) => ({ id, nodes: tree.nodes, scanned: tree.lastScanned })),
    (now, before = []) => {
      const isNew = now.some(({ id, scanned }) => scanned && !before.find((b) => b.id === id)?.scanned)
      if (isNew || active.value) updateIndex()
      if (active.value && !searching.value) run()
    }
  )

  return { query, results, total, searching, indexing, active, updateIndex, search, clear }
})
