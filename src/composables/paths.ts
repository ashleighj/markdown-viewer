/** File types shown in the tree and opened by links. */
export const isMarkdownPath = (path: string) => /\.(md|markdown|mdown)$/i.test(path)

/** True for addresses with a scheme (https:, mailto:, data:) or a host (//example.com). */
export const isExternal = (address: string) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(address)

export function decode(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text // a stray %, as in "100%.md"
  }
}

export interface LocalPath {
  path: string // from the workspace root, '' for the root itself
  section: string
}

/**
 * Finds the file that an address in a document points to. Returns null for paths
 * outside the workspace.
 */
export function resolveLocalPath(fromFile: string, address: string): LocalPath | null {
  const [, target, hash = ''] = /^([^#]*)(?:#(.*))?$/s.exec(address)!
  const section = decode(hash)
  const encodedPath = target.split('?')[0]
  if (!encodedPath) return { path: fromFile, section }

  const path = decode(encodedPath)
  const parts = path.startsWith('/') ? [] : fromFile.split('/').slice(0, -1)
  for (const part of path.split('/')) {
    if (part === '..') {
      if (parts.length === 0) return null
      parts.pop()
    } else if (part && part !== '.') {
      parts.push(part)
    }
  }
  return { path: parts.join('/'), section }
}

/** The app address of a file. Takes a plain path; the router does the encoding. */
export function fileRoute(workspaceId: string, path: string, section?: string, line?: number) {
  const query: Record<string, string> = {}
  if (section) query.section = section
  if (line) query.line = String(line)
  return { name: 'file', params: { workspaceId, path }, query }
}

/** The app address of a markdown page on the web. */
export function urlRoute(url: string, section?: string) {
  return { name: 'url', query: section ? { u: url, section } : { u: url } }
}
