import { describe, expect, it } from 'vitest'
import { isMarpDocument } from '../../src/composables/marpDetect'
import { createIgnore, ignoreRuleFor, parseIgnoreRule } from '../../src/composables/useIgnore'
import { createLimit } from '../../src/composables/limit'
import { normalize } from '../../src/composables/useUrlFetch'

describe('isMarpDocument', () => {
  it('needs marp: true in the front matter', () => {
    expect(isMarpDocument('---\nmarp: true\n---\n# Hi')).toBe(true)
    expect(isMarpDocument('---\r\ntitle: x\r\nmarp: true\r\n---\r\n')).toBe(true)
    expect(isMarpDocument('---\nmarp: false\n---\n')).toBe(false)
    expect(isMarpDocument('# Hi\n\nmarp: true')).toBe(false)
  })
})

describe('URL normalising', () => {
  it.each([
    ['https://github.com/o/r/blob/main/docs/a.md', 'https://raw.githubusercontent.com/o/r/main/docs/a.md'],
    ['https://github.com/o/r/raw/main/a.md', 'https://raw.githubusercontent.com/o/r/main/a.md'],
    ['https://gist.github.com/o/abc123', 'https://gist.githubusercontent.com/o/abc123/raw'],
    [' https://example.test/a.md ', 'https://example.test/a.md'],
  ])('converts %s', (input, expected) => {
    expect(normalize(input)).toBe(expected)
  })

  it.each(['', 'not a url', 'http://example.test/a.md', 'javascript:alert(1)'])('rejects "%s"', (input) => {
    expect(() => normalize(input)).toThrow()
  })
})

describe('ignore rules', () => {
  it('ignores a folder and everything in it', () => {
    const isIgnored = createIgnore(['drafts/**'])
    expect(isIgnored('drafts')).toBe(true)
    expect(isIgnored('drafts/a/b.md')).toBe(true)
    expect(isIgnored('notes/a.md')).toBe(false)
  })

  it.each(['(auth)', '[draft]', 'a*b', 'c++', '{x}', 'what?', '!x'])('matches the folder "%s" only', (name) => {
    const isIgnored = createIgnore([ignoreRuleFor(name, 'directory')])
    expect(isIgnored(`${name}/a.md`)).toBe(true)
    expect(isIgnored('other/a.md')).toBe(false)
  })

  it('tidies typed rules and rejects ones that cannot work', () => {
    expect(parseIgnoreRule(' ./drafts/ ')).toBe('drafts/**')
    expect(parseIgnoreRule('**/draft-*')).toBe('**/draft-*')
    expect(() => parseIgnoreRule('  ')).toThrow()
    expect(() => parseIgnoreRule('!a.md')).toThrow()
  })

  it('covers nested and dot folders', () => {
    const isIgnored = createIgnore(['**/node_modules/**', '**/.git/**'])
    for (const path of ['node_modules', 'a/b/node_modules', 'node_modules/.pnpm/x/README.md', '.git/x.md']) {
      expect(isIgnored(path)).toBe(true)
    }
    expect(isIgnored('my_node_modules/a.md')).toBe(false)
  })

  it('covers everything in a folder matched by name alone', () => {
    const isIgnored = createIgnore(['**/drafts'])
    expect(isIgnored('x/drafts/deep/a.md')).toBe(true)
    expect(isIgnored('x/drafts.md')).toBe(false)
  })
})

describe('createLimit', () => {
  it('never runs more than the limit, and runs everything', async () => {
    const limit = createLimit(3)
    let running = 0
    let most = 0
    const task = (i: number) => async () => {
      most = Math.max(most, ++running)
      await new Promise((r) => setTimeout(r, 1))
      running--
      if (i === 4) throw new Error('one failure')
      return i
    }
    const results = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => limit(task(i))))
    expect(most).toBe(3)
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(19)
  })
})
