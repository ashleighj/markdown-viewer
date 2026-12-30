import { defineStore } from 'pinia'
import { markRaw, reactive, watch } from 'vue'
import type { FileNode, Workspace } from '../types'
import { createIgnore } from '../composables/useIgnore'
import { applyIgnore, sameTree, scanFolder } from '../composables/scanFolder'
import { useUiStore } from './uiStore'
import { useWorkspaceStore } from './workspaceStore'

interface WorkspaceTree {
  nodes: FileNode[]
  error: string | null
  lastScanned: number | null
}

interface Job {
  timer: number
  running: Promise<void> | null
  again: boolean // asked for during a scan, so scan once more after it
}

const SCAN_EVERY = 10_000

/** The files in each folder, kept up to date while the tab is visible. */
export const useFileTreeStore = defineStore('fileTree', () => {
  const workspaces = useWorkspaceStore()
  const ui = useUiStore()
  const trees = reactive<Record<string, WorkspaceTree>>({})
  const expandedPaths = reactive<Record<string, Set<string>>>({})
  const collapsed = reactive(new Set<string>()) // workspaces closed in the sidebar
  const jobs = new Map<string, Job>()

  // Read back after creating: the assignment itself returns an object Vue does not track.
  function getTree(workspaceId: string): WorkspaceTree {
    trees[workspaceId] ??= { nodes: markRaw([]), error: null, lastScanned: null }
    return trees[workspaceId]
  }

  function getExpanded(workspaceId: string): Set<string> {
    expandedPaths[workspaceId] ??= new Set()
    return expandedPaths[workspaceId]
  }

  function toggleExpanded(workspaceId: string, node: FileNode) {
    const set = getExpanded(workspaceId)
    if (set.delete(node.path)) return
    set.add(node.path)
    if (node.ignored && !node.children) scan(workspaceId)
  }

  /** Opens every folder above a file or folder, and a folder itself. */
  function openTo(workspaceId: string, path: string) {
    const set = getExpanded(workspaceId)
    const parts = path.split('/')
    if (findNode(getTree(workspaceId).nodes, path)?.type === 'file') parts.pop()
    for (let i = 1; i <= parts.length; i++) set.add(parts.slice(0, i).join('/'))
    collapsed.delete(workspaceId)
  }

  /** Reads a folder now, then every ten seconds. Resolves after the first scan. */
  function start(workspaceId: string): Promise<void> {
    if (!jobs.has(workspaceId)) jobs.set(workspaceId, { timer: 0, running: null, again: false })
    return scan(workspaceId)
  }

  function stop(workspaceId: string) {
    clearTimeout(jobs.get(workspaceId)?.timer)
    jobs.delete(workspaceId)
  }

  function remove(workspaceId: string) {
    stop(workspaceId)
    delete trees[workspaceId]
    delete expandedPaths[workspaceId]
    collapsed.delete(workspaceId)
  }

  // One scan at a time for each folder. The next is timed from the end of the last,
  // with longer gaps for folders that take long to read.
  function scan(workspaceId: string): Promise<void> {
    const job = jobs.get(workspaceId)
    if (!job) return Promise.resolve()
    if (job.running) {
      job.again = true
      return job.running
    }
    clearTimeout(job.timer)
    const started = performance.now()
    job.running = (async () => {
      do {
        job.again = false
        await scanOnce(workspaceId, job)
      } while (job.again && jobs.get(workspaceId) === job)
      job.running = null
      if (jobs.get(workspaceId) !== job) return
      const wait = Math.max(SCAN_EVERY, (performance.now() - started) * 10)
      job.timer = window.setTimeout(() => { if (!document.hidden) scan(workspaceId) }, wait)
    })()
    return job.running
  }

  async function scanOnce(workspaceId: string, job: Job) {
    const ws = workspaces.workspaces.find((w) => w.id === workspaceId)
    if (!ws) return stop(workspaceId)
    const patterns = ws.ignorePatterns
    const expanded = getExpanded(workspaceId)
    let nodes: FileNode[] = []
    let error: string | null = null
    try {
      nodes = await scanFolder(ws.directoryHandle, {
        isIgnored: createIgnore(patterns),
        openIgnored: (path) => ui.showIgnoredFiles && expanded.has(path),
      })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotAllowedError') {
        stop(workspaceId)
        workspaces.permissionLost(workspaceId)
        return
      }
      error = 'This folder could not be read. It may have been moved or deleted.'
    }
    if (jobs.get(workspaceId) !== job) return // removed meanwhile
    if (ws.ignorePatterns !== patterns) {
      job.again = true // these results follow the old rules
      return
    }
    const tree = getTree(workspaceId)
    tree.error = error
    if (error) return // keep the last good list
    if (!sameTree(tree.nodes, nodes)) tree.nodes = markRaw(nodes)
    tree.lastScanned = Date.now()
  }

  // New rules show at once. The scan then reads folders that are no longer ignored.
  watch(
    () => workspaces.workspaces.map((ws): [Workspace, string[]] => [ws, ws.ignorePatterns]),
    (now, before) => {
      for (const [ws, patterns] of now) {
        const old = before.find(([w]) => w.id === ws.id)
        if (!old || old[1] === patterns || !trees[ws.id]) continue
        trees[ws.id].nodes = markRaw(applyIgnore(trees[ws.id].nodes, createIgnore(patterns)))
        scan(ws.id)
      }
    }
  )

  // Folders that were open before may not have been read yet.
  watch(() => ui.showIgnoredFiles, (show) => {
    if (show) for (const id of jobs.keys()) scan(id)
  })

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return
    for (const [id, job] of jobs) {
      const age = Date.now() - (trees[id]?.lastScanned ?? 0)
      if (!job.running && age >= SCAN_EVERY) scan(id)
    }
  })

  function findNode(nodes: FileNode[], path: string): FileNode | null {
    for (const node of nodes) {
      if (node.path === path) return node
      if (node.children && path.startsWith(`${node.path}/`)) return findNode(node.children, path)
    }
    return null
  }

  function visibleFiles(workspaceId: string): FileNode[] {
    const files: FileNode[] = []
    const collect = (nodes: FileNode[]) => {
      for (const node of nodes) {
        if (node.ignored) continue
        if (node.type === 'file') files.push(node)
        else if (node.children) collect(node.children)
      }
    }
    if (trees[workspaceId]) collect(trees[workspaceId].nodes)
    return files
  }

  return {
    trees,
    collapsed,
    getTree,
    getExpanded,
    toggleExpanded,
    openTo,
    start,
    remove,
    findNode,
    visibleFiles,
  }
})
