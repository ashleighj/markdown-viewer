import { describe, expect, it } from 'vitest'
import { isMarpDocument } from '../../src/composables/marpDetect'
import { ignoreRuleFor, parseIgnoreRule, useIgnore } from '../../src/composables/useIgnore'
import { useUrlFetch } from '../../src/composables/useUrlFetch'

describe('isMarpDocument', () => {
  it('needs marp: true in the front matter', () => {
    expect(isMarpDocument('---\nmarp: true\n---\n# Hi')).toBe(true)
    expect(isMarpDocument('---\r\ntitle: x\r\nmarp: true\r\n---\r\n')).toBe(true)
    expect(isMarpDocument('---\nmarp: false\n---\n')).toBe(false)
    expect(isMarpDocument('# Hi\n\nmarp: true')).toBe(false)
  })
})

describe('URL normalising', () => {
  const { normalize } = useUrlFetch()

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
    const { isIgnored } = useIgnore(['drafts/**'])
    expect(isIgnored('drafts')).toBe(true)
    expect(isIgnored('drafts/a/b.md')).toBe(true)
    expect(isIgnored('notes/a.md')).toBe(false)
  })

  it.each(['(auth)', '[draft]', 'a*b', 'c++', '{x}', 'what?', '!x'])('matches the folder "%s" only', (name) => {
    const { isIgnored } = useIgnore([ignoreRuleFor(name, 'directory')])
    expect(isIgnored(`${name}/a.md`)).toBe(true)
    expect(isIgnored('other/a.md')).toBe(false)
  })

  it('tidies typed rules and rejects ones that cannot work', () => {
    expect(parseIgnoreRule(' ./drafts/ ')).toBe('drafts/**')
    expect(parseIgnoreRule('**/draft-*')).toBe('**/draft-*')
    expect(() => parseIgnoreRule('  ')).toThrow()
    expect(() => parseIgnoreRule('!a.md')).toThrow()
  })

  it.fails('covers dot folders inside an ignored folder', () => {
    expect(useIgnore(['node_modules/**']).isIgnored('node_modules/.pnpm/x/README.md')).toBe(true)
  })
})
