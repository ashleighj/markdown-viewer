import { describe, expect, it } from 'vitest'
import { splitFrontMatter } from '../../src/composables/frontMatter'
import { isExternal, resolveLocalPath } from '../../src/composables/paths'

describe('resolveLocalPath', () => {
  it.each([
    ['b.md', 'docs/b.md', ''],
    ['./x/../b.md', 'docs/b.md', ''],
    ['../b.md', 'b.md', ''],
    ['/b.md', 'b.md', ''],
    ['my%20doc.md', 'docs/my doc.md', ''],
    ['caf%C3%A9.png', 'docs/café.png', ''],
    ['café.png', 'docs/café.png', ''],
    ['100%.md', 'docs/100%.md', ''],
    ['100%25.md', 'docs/100%.md', ''],
    ['what%3F.md', 'docs/what?.md', ''],
    ['p.png?raw=true', 'docs/p.png', ''],
    ['b.md?x#caf%C3%A9', 'docs/b.md', 'café'],
    ['#part', 'docs/a.md', 'part'],
    ['guide/', 'docs/guide', ''],
    ['..', '', ''],
    ['/', '', ''],
  ])('resolves %s', (address, path, section) => {
    expect(resolveLocalPath('docs/a.md', address)).toEqual({ path, section })
  })

  it.each(['../../b.md', '/../b.md', '%2E%2E/../b.md'])('refuses %s, which leaves the folder', (address) => {
    expect(resolveLocalPath('docs/a.md', address)).toBeNull()
  })
})

it('tells external addresses from local ones', () => {
  for (const a of ['https://a.test', '//a.test/x', 'mailto:a@b.test', 'DATA:x']) expect(isExternal(a)).toBe(true)
  for (const a of ['a.md', '/a.md', '#x', '../a:b/c.md']) expect(isExternal(a)).toBe(false)
})

describe('splitFrontMatter', () => {
  it('separates front matter from the text', () => {
    expect(splitFrontMatter('---\ntitle: x\ntags:\n  - a\n---\n# Hi')).toEqual({
      frontMatter: 'title: x\ntags:\n  - a',
      body: '# Hi',
      bodyLine: 5,
    })
    expect(splitFrontMatter('---\r\ntitle: x\r\n---\r\nHi').body).toBe('Hi')
  })

  it.each(['# Hi', '---\n\nText\n\n---\n', '---\nJust text\n---\n', '---\ntitle: x\nno end'])(
    'leaves %j alone',
    (source) => {
      expect(splitFrontMatter(source)).toEqual({ frontMatter: '', body: source, bodyLine: 0 })
    }
  )
})
