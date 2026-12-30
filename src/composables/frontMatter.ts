/**
 * Splits YAML front matter from the text. The first line must look like "key: value",
 * so a document that opens with a horizontal rule is left alone.
 */
export function splitFrontMatter(source: string): {
  frontMatter: string
  body: string
  bodyLine: number // lines before the body
} {
  const match = /^\uFEFF?---[ \t]*\r?\n((?:[\w"'-][^\r\n]*?:(?:[ \t]|\r?\n)|#)[\s\S]*?(?:\r?\n)?)---[ \t]*(?:\r?\n|$)/.exec(source)
  if (!match) return { frontMatter: '', body: source, bodyLine: 0 }
  return {
    frontMatter: match[1].trim(),
    body: source.slice(match[0].length),
    bodyLine: match[0].split('\n').length - 1,
  }
}
