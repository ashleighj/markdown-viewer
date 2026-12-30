import picomatch from 'picomatch'
import { computed, type Ref, isRef } from 'vue'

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

export function useIgnore(patterns: Ref<string[]> | string[]) {
  const matcher = computed(() => {
    const p = isRef(patterns) ? patterns.value : patterns
    if (p.length === 0) return () => false
    return picomatch(p)
  })

  function isIgnored(path: string): boolean {
    return matcher.value(path)
  }

  return { isIgnored }
}
