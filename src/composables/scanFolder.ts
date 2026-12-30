import type { FileNode } from '../types'
import { createLimit } from './limit'
import { isMarkdownPath } from './paths'

export interface ScanOptions {
  isIgnored: (path: string) => boolean
  /** Whether to look inside an ignored folder. */
  openIgnored: (path: string) => boolean
}

const limit = createLimit(16)

/**
 * Lists the markdown files in a folder. Ignored folders are not read. Throws only if
 * the folder itself cannot be read; a subfolder that cannot is marked instead.
 */
export function scanFolder(root: FileSystemDirectoryHandle, options: ScanOptions): Promise<FileNode[]> {
  return scan(root, '', false, options)
}

async function scan(
  dir: FileSystemDirectoryHandle,
  path: string,
  parentIgnored: boolean,
  options: ScanOptions
): Promise<FileNode[]> {
  const entries = await limit(async () => {
    const found: FileSystemHandle[] = []
    for await (const entry of dir.values()) found.push(entry)
    return found
  })

  const nodes = await Promise.all(
    entries.map(async (entry): Promise<FileNode | null> => {
      const entryPath = path ? `${path}/${entry.name}` : entry.name
      if (entry.kind === 'file' && !isMarkdownPath(entry.name)) return null
      const ignored = parentIgnored || options.isIgnored(entryPath)
      const node = { name: entry.name, path: entryPath, ignored }

      if (entry.kind === 'file') {
        return { ...node, type: 'file', handle: entry as FileSystemFileHandle, count: ignored ? 0 : 1 }
      }
      if (ignored && !options.openIgnored(entryPath)) return { ...node, type: 'directory', count: 0 }

      try {
        const children = await scan(entry as FileSystemDirectoryHandle, entryPath, ignored, options)
        if (children.length === 0 && !ignored) return null
        return { ...node, type: 'directory', children, count: countOf(children) }
      } catch (e) {
        if (e instanceof DOMException && e.name === 'NotFoundError') return null // just deleted
        return { ...node, type: 'directory', children: [], count: 0, unreadable: true }
      }
    })
  )
  return nodes.filter((n) => n !== null).sort(byTypeThenName)
}

const countOf = (nodes: FileNode[]) => nodes.reduce((sum, n) => sum + n.count, 0)

const { compare } = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

function byTypeThenName(a: FileNode, b: FileNode) {
  if (a.type !== b.type) return a.type === 'directory' ? -1 : 1
  return compare(a.name, b.name)
}

/** Applies new ignore rules to a finished scan. Newly shown folders still need a scan. */
export function applyIgnore(
  nodes: FileNode[],
  isIgnored: (path: string) => boolean,
  parentIgnored = false
): FileNode[] {
  return nodes.map((node) => {
    const ignored = parentIgnored || isIgnored(node.path)
    if (node.type === 'file') return { ...node, ignored, count: ignored ? 0 : 1 }
    const children = node.children && applyIgnore(node.children, isIgnored, ignored)
    return { ...node, ignored, children, count: children ? countOf(children) : 0 }
  })
}

export function sameTree(a: FileNode[] | undefined, b: FileNode[] | undefined): boolean {
  if (!a || !b) return a === b
  return (
    a.length === b.length &&
    a.every((node, i) => {
      const other = b[i]
      return (
        node.path === other.path &&
        node.type === other.type &&
        node.ignored === other.ignored &&
        node.unreadable === other.unreadable &&
        sameTree(node.children, other.children)
      )
    })
  )
}
