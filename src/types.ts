export interface Workspace {
  id: string
  name: string
  directoryHandle: FileSystemDirectoryHandle
  ignorePatterns: string[]
  addedAt: string
}

export interface FileNode {
  name: string
  path: string
  type: 'file' | 'directory'
  ignored: boolean
  handle?: FileSystemFileHandle // files only
  children?: FileNode[] // missing for an ignored folder that has not been opened
  count: number // files that are not ignored, including in subfolders
  unreadable?: boolean
}

export interface TocEntry {
  id: string
  text: string
  level: number
}

export interface SearchResult {
  workspaceId: string
  workspaceName: string
  filePath: string
  matches: SearchMatch[]
}

export interface SearchMatch {
  line: number // from 1
  text: string
}
