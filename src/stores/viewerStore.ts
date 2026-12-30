import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { Workspace } from '../types'
import { useFileSystem } from '../composables/useFileSystem'
import { fetchMarkdown } from '../composables/useUrlFetch'
import { useUiStore } from './uiStore'
import { useWorkspaceStore } from './workspaceStore'

export type Status =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'too-large'
  | 'web-page'
  | 'needs-permission'
  | 'error'

const LARGE = 500 * 1024

const NOT_FOUND = 'File not found. It may have been moved or deleted.'

/**
 * The open document. The page address decides what is open: the views call openFile
 * and openUrl when it changes, and nothing else should.
 */
export const useViewerStore = defineStore('viewer', () => {
  const { getFile } = useFileSystem()

  const status = ref<Status>('idle')
  const error = ref('')
  const activeWorkspaceId = ref<string | null>(null)
  const activeFilePath = ref<string | null>(null)
  const sourceUrl = ref<string | null>(null)
  const content = ref('')
  const size = ref(0)
  const missing = ref(false) // the open file has gone from disk
  const refreshing = ref(false)
  const loadId = ref(0) // a new number for each document opened
  const jumps = ref(0) // goes up when a link to the open place is used again
  const renderVersion = ref(0) // goes up when the document on screen changes

  let openedUrl = ''
  let workspace: Workspace | null = null
  let stamp = ''
  let misses = 0
  let checking = false
  let heldText = '' // fetched, but waiting for "Render anyway"
  let request: AbortController | null = null

  /** Starts a new document. Anything still loading for the last one is dropped. */
  function begin(next: { workspaceId?: string; path?: string; url?: string }): number {
    request?.abort()
    request = null
    activeWorkspaceId.value = next.workspaceId ?? null
    activeFilePath.value = next.path ?? null
    sourceUrl.value = next.url ?? null
    content.value = ''
    heldText = ''
    error.value = ''
    missing.value = false
    refreshing.value = false
    workspace = null
    stamp = ''
    misses = 0
    status.value = 'loading'
    return ++loadId.value
  }

  function fail(message: string) {
    error.value = message
    status.value = 'error'
  }

  function show(text: string) {
    content.value = text
    missing.value = false
    misses = 0
    status.value = 'ready'
  }

  function clear(workspaceId?: string) {
    begin({ workspaceId })
    status.value = 'idle'
  }

  /** Names a file that cannot be opened yet, and says why. */
  function hold(workspaceId: string, path: string, reason: 'loading' | 'needs-permission' | 'error', message = '') {
    begin({ workspaceId, path })
    if (reason === 'error') fail(message)
    else status.value = reason
  }

  const stampOf = (file: File) => `${file.lastModified}:${file.size}`
  const isMissing = (e: unknown) =>
    e instanceof TypeError ||
    (e instanceof DOMException && ['NotFoundError', 'TypeMismatchError'].includes(e.name))
  const isRefused = (e: unknown) => e instanceof DOMException && e.name === 'NotAllowedError'

  async function openFile(ws: Workspace, path: string, allowLarge = false) {
    const run = begin({ workspaceId: ws.id, path })
    const isStale = () => run !== loadId.value
    workspace = ws
    try {
      const file = await getFile(ws.directoryHandle, path)
      if (isStale()) return
      size.value = file.size
      if (file.size > LARGE && !allowLarge) {
        status.value = 'too-large'
        return
      }
      const text = await file.text()
      if (isStale()) return
      stamp = stampOf(file)
      show(text)
    } catch (e) {
      if (isStale()) return
      if (isRefused(e)) useWorkspaceStore().permissionLost(ws.id)
      else fail(isMissing(e) ? NOT_FOUND : `This file could not be read. ${(e as Error).message}`)
    }
  }

  /** Shows the file's latest version, in place. Safe to call often. */
  async function checkForChanges() {
    const path = activeFilePath.value
    const canCheck = status.value === 'ready' || status.value === 'error'
    if (!workspace || !path || !canCheck || checking) return
    const ws = workspace
    const run = loadId.value
    checking = true
    try {
      const file = await getFile(ws.directoryHandle, path)
      if (run !== loadId.value) return
      if (stampOf(file) === stamp) {
        missing.value = false
        misses = 0
        return
      }
      // A file that appeared after "not found" gets the size check of a normal open.
      if (status.value === 'error') {
        await openFile(ws, path)
        return
      }
      const text = await file.text()
      if (run !== loadId.value) return
      stamp = stampOf(file)
      show(text)
    } catch (e) {
      if (run !== loadId.value || status.value !== 'ready') return
      if (isRefused(e)) useWorkspaceStore().permissionLost(ws.id)
      // Many editors save by replacing the file, so one miss can be a save in progress.
      else if (isMissing(e) && ++misses >= 2) missing.value = true
    } finally {
      checking = false
    }
  }

  /** Returns whether the address gave us a document. */
  async function openUrl(url: string): Promise<boolean> {
    const run = begin({ path: url, url })
    openedUrl = url
    const controller = (request = new AbortController())
    try {
      const page = await fetchMarkdown(url, { signal: controller.signal })
      if (run !== loadId.value) return false
      sourceUrl.value = page.address
      size.value = page.size
      if (page.isWebPage || page.size > LARGE) {
        heldText = page.text
        status.value = page.isWebPage ? 'web-page' : 'too-large'
        return !page.isWebPage
      }
      show(page.text)
      return true
    } catch (e) {
      if (run === loadId.value) fail((e as Error).message)
      return false
    }
  }

  /** Fetches the open URL again, keeping the current text until it arrives. */
  async function refreshUrl() {
    if (status.value !== 'ready' || refreshing.value) return
    const run = loadId.value
    const controller = (request = new AbortController())
    refreshing.value = true
    try {
      const page = await fetchMarkdown(openedUrl, { signal: controller.signal, cache: 'reload' })
      if (run === loadId.value) show(page.text)
    } catch (e) {
      if (run === loadId.value) useUiStore().notice = `Could not refresh. ${(e as Error).message}`
    } finally {
      if (run === loadId.value) refreshing.value = false
    }
  }

  /** Opens the same document again, after a click on what is already open. */
  async function reload() {
    if (workspace && activeFilePath.value) {
      if (status.value === 'ready') await checkForChanges()
      else await openFile(workspace, activeFilePath.value)
    } else if (openedUrl && sourceUrl.value) {
      if (status.value === 'ready') await refreshUrl()
      else await openUrl(openedUrl)
    }
  }

  /** Goes ahead after the warning about a large file or a web page. */
  async function openAnyway() {
    if (workspace && activeFilePath.value) await openFile(workspace, activeFilePath.value, true)
    else show(heldText)
  }

  const title = computed(() => {
    const path = activeFilePath.value
    return path ? `${path.split('/').pop() || path} — Markdown Viewer` : 'Markdown Viewer'
  })
  watch(title, (value) => { document.title = value })

  return {
    status,
    error,
    activeWorkspaceId,
    activeFilePath,
    sourceUrl,
    content,
    size,
    missing,
    refreshing,
    loadId,
    jumps,
    renderVersion,
    clear,
    hold,
    openFile,
    checkForChanges,
    openUrl,
    refreshUrl,
    reload,
    openAnyway,
  }
})
