import picomatch from 'picomatch'

/** The rule that ignores exactly this file or folder. */
export function ignoreRuleFor(path: string, type: 'file' | 'directory'): string {
  const escaped = path.replace(/[\\!*?+@|()[\]{}]/g, '\\$&')
  return type === 'directory' ? `${escaped}/**` : escaped
}

/** Tidies a typed rule. Throws a readable error if it cannot work. */
export function parseIgnoreRule(input: string): string {
  let rule = input.trim().replace(/^(\.?\/)+/, '')
  if (rule.endsWith('/')) rule += '**'
  if (!rule) throw new Error('Enter a file, folder or pattern.')
  if (rule.startsWith('!') && !rule.startsWith('!(')) {
    throw new Error('Rules that start with ! would ignore everything else.')
  }
  try {
    picomatch(rule)
  } catch {
    throw new Error('This pattern is not valid.')
  }
  return rule
}

/** A rule that matches a folder also covers everything in it. */
export function createIgnore(patterns: string[]): (path: string) => boolean {
  if (patterns.length === 0) return () => false
  const matches = picomatch(patterns, { dot: true })
  return (path) => {
    for (let end = path.indexOf('/'); end !== -1; end = path.indexOf('/', end + 1)) {
      if (matches(path.slice(0, end))) return true
    }
    return matches(path)
  }
}
