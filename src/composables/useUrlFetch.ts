export interface FetchedMarkdown {
  text: string
  resolvedUrl: string
  displayUrl: string
}

export function useUrlFetch() {
  function normalize(input: string): string {
    const trimmed = input.trim()
    if (!trimmed) throw new Error('URL is empty')

    let url: URL
    try {
      url = new URL(trimmed)
    } catch {
      throw new Error('Not a valid URL')
    }

    if (url.protocol !== 'https:') {
      throw new Error('Only https:// URLs are supported')
    }

    if (url.hostname === 'github.com') {
      // /owner/repo/blob/<ref>/<path> -> raw.githubusercontent.com/owner/repo/<ref>/<path>
      const m = url.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/)
      if (m) {
        return `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`
      }
      // /owner/repo/raw/<ref>/<path> -> same target
      const r = url.pathname.match(/^\/([^/]+)\/([^/]+)\/raw\/(.+)$/)
      if (r) {
        return `https://raw.githubusercontent.com/${r[1]}/${r[2]}/${r[3]}`
      }
    }

    if (url.hostname === 'gist.github.com') {
      // /owner/<gistId> -> /owner/<gistId>/raw (latest revision, returns first file)
      const m = url.pathname.match(/^\/([^/]+)\/([a-f0-9]+)\/?$/i)
      if (m) {
        return `https://gist.githubusercontent.com/${m[1]}/${m[2]}/raw`
      }
    }

    return url.toString()
  }

  async function fetchMarkdown(input: string): Promise<FetchedMarkdown> {
    const resolvedUrl = normalize(input)
    let res: Response
    try {
      res = await fetch(resolvedUrl, { redirect: 'follow' })
    } catch (e: any) {
      throw new Error(
        `Could not fetch URL (network error or blocked by CORS). ${e?.message ?? ''}`.trim()
      )
    }
    if (!res.ok) {
      throw new Error(`Fetch failed: ${res.status} ${res.statusText}`)
    }
    const text = await res.text()
    return { text, resolvedUrl, displayUrl: input.trim() }
  }

  return { normalize, fetchMarkdown }
}
