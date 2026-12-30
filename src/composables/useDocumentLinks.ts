import { useRouter } from 'vue-router'
import { useFileTreeStore } from '../stores/fileTreeStore'
import { useUiStore } from '../stores/uiStore'
import { useViewerStore } from '../stores/viewerStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import type { FileNode } from '../types'
import { createIgnore } from './useIgnore'
import { decode, fileRoute, isExternal, isMarkdownPath, resolveLocalPath, urlRoute } from './paths'
import { useFileSystem } from './useFileSystem'
import { useReveal } from './useReveal'
import type { ImageResult, LinkTarget } from './useDocumentParts'

/** Works out where links and images in the open document lead. */
export function useDocumentLinks() {
  const router = useRouter()
  const viewer = useViewerStore()
  const workspaces = useWorkspaceStore()
  const trees = useFileTreeStore()
  const ui = useUiStore()
  const { loadImage } = useFileSystem()
  const reveal = useReveal()

  const appLink = (to: ReturnType<typeof fileRoute> | ReturnType<typeof urlRoute>) =>
    router.resolve(to).href

  function resolveWebLink(href: string, source: string): LinkTarget {
    let url: URL
    try {
      url = new URL(href, source)
    } catch {
      return null
    }
    if (href.startsWith('#')) {
      const current = router.currentRoute.value.query.u
      return { href: appLink(urlRoute(String(current), decode(href.slice(1)))) }
    }
    if (isExternal(href) || !isMarkdownPath(decode(url.pathname))) return { href: url.href, newTab: true }
    const section = decode(url.hash.slice(1))
    url.hash = ''
    return { href: appLink(urlRoute(url.href, section)) }
  }

  function resolveLink(href: string): LinkTarget {
    if (isExternal(href) && !/^(https?:|\/\/)/i.test(href)) return null // mailto:, tel:
    if (viewer.sourceUrl) return resolveWebLink(href, viewer.sourceUrl)
    if (isExternal(href)) return { href, newTab: true }

    const workspaceId = viewer.activeWorkspaceId
    if (!workspaceId || !viewer.activeFilePath) return null

    const explain = (text: string): LinkTarget => ({ title: text, action: () => { ui.notice = text } })
    const target = resolveLocalPath(viewer.activeFilePath, href)
    if (!target) return explain('This link points outside the folder you added.')
    const { path, section } = target
    if (path === viewer.activeFilePath) return { href: appLink(fileRoute(workspaceId, path, section)) }

    const { nodes } = trees.getTree(workspaceId)
    const node = path ? trees.findNode(nodes, path) : null
    if (node?.type === 'file') return { href: appLink(fileRoute(workspaceId, path, section)) }

    const children = path ? node?.children : nodes
    if (children) {
      const index = findIndex(children)
      if (index) return { href: appLink(fileRoute(workspaceId, index.path, section)) }
      return { title: 'Show this folder in the sidebar', action: () => reveal(workspaceId, path) }
    }

    // Ignored folders are not scanned, so nothing is known about the files in them.
    const rules = workspaces.workspaces.find((w) => w.id === workspaceId)?.ignorePatterns ?? []
    const unknown = createIgnore(rules)(path)
    if (isMarkdownPath(path)) {
      return { href: appLink(fileRoute(workspaceId, path, section)), broken: !unknown }
    }
    if (unknown) return explain(`“${path}” is hidden by your ignore rules.`)
    if (href.split(/[?#]/)[0].endsWith('/')) return explain(`No markdown files in “${path}”.`)
    return explain(`“${path}” is not a markdown file, so it can’t be opened here.`)
  }

  async function resolveImage(src: string): Promise<ImageResult> {
    if (viewer.sourceUrl) {
      try {
        return { url: new URL(src, viewer.sourceUrl).href }
      } catch {
        return { problem: `Image address is not valid: ${src}` }
      }
    }
    const workspace = workspaces.workspaces.find((w) => w.id === viewer.activeWorkspaceId)
    const target = workspace && resolveLocalPath(viewer.activeFilePath ?? '', src)
    if (!target) return { problem: `Image not found: ${src}` }
    return loadImage(workspace.directoryHandle, target.path)
  }

  return { resolveLink, resolveImage }
}

function findIndex(nodes: FileNode[]): FileNode | undefined {
  const named = (name: RegExp) => nodes.find((n) => n.type === 'file' && name.test(n.name))
  return named(/^readme\.\w+$/i) ?? named(/^index\.\w+$/i)
}
