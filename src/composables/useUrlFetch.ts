const MAX_SIZE = 10 * 1024 * 1024 // 10 MB

export interface FetchedMarkdown {
  text: string
  address: string // where it was found, after redirects
  size: number
  isWebPage: boolean
}

/** Turns GitHub and gist page addresses into raw ones. Throws if the address cannot work. */
export function normalize(input: string): string {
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

export async function fetchMarkdown(input: string, init: RequestInit): Promise<FetchedMarkdown> {
  const address = normalize(input)
  let res: Response
  try {
    res = await fetch(address, init)
  } catch {
    throw new Error('This address could not be reached, or the site does not allow other pages to read it.')
  }
  if (!res.ok) throw new Error(`The site answered with an error: ${res.status} ${res.statusText}`.trim())

  const { text, size } = await readText(res)
  return {
    text,
    size,
    address: res.url || address,
    isWebPage: /^(text\/html|application\/xhtml)/i.test(res.headers.get('content-type') ?? ''),
  }
}

/** Reads a response, stopping as soon as it is too big. */
async function readText(res: Response): Promise<{ text: string; size: number }> {
  const tooBig = () => new Error('This file is over 10 MB, which is too large to open.')
  if (Number(res.headers.get('content-length')) > MAX_SIZE) {
    await res.body?.cancel()
    throw tooBig()
  }
  if (!res.body) return { text: '', size: 0 }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return { text: text + decoder.decode(), size }
    size += value.length
    if (size > MAX_SIZE) {
      await reader.cancel()
      throw tooBig()
    }
    text += decoder.decode(value, { stream: true })
  }
}
