import type { ImageResult } from './useDocumentParts'

const IMAGE_EXTENSION = /\.(png|jpe?g|gif|svg|webp|avif|bmp|ico)$/i
const MAX_IMAGE_SIZE = 10 * 1024 * 1024 // 10 MB

export function useFileSystem() {
  function isSupported(): boolean {
    return 'showDirectoryPicker' in window
  }

  /** Returns null if the person cancels. */
  async function pickDirectory(): Promise<FileSystemDirectoryHandle | null> {
    try {
      return await window.showDirectoryPicker({ mode: 'read' })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return null
      throw e
    }
  }

  async function getFile(root: FileSystemDirectoryHandle, path: string): Promise<File> {
    const parts = path.split('/')
    const name = parts.pop()!
    let dir = root
    for (const part of parts) dir = await dir.getDirectoryHandle(part)
    return (await dir.getFileHandle(name)).getFile()
  }

  /** Loads an image as a blob: address. The caller must release it. */
  async function loadImage(root: FileSystemDirectoryHandle, path: string): Promise<ImageResult> {
    if (!IMAGE_EXTENSION.test(path)) return { problem: `Image type not supported: ${path}` }
    let file: File
    try {
      file = await getFile(root, path)
    } catch {
      return { problem: `Image not found: ${path}` }
    }
    if (file.size > MAX_IMAGE_SIZE) return { problem: `Image is over 10 MB: ${path}` }
    return { url: URL.createObjectURL(file) }
  }

  return { isSupported, pickDirectory, getFile, loadImage }
}
