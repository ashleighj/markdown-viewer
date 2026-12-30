import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

// A second line of defence behind src/composables/sanitize.ts: blocks injected scripts.
// It cannot stop data leaving the page, because Open URL needs to reach any https site.
const POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'", // Shiki uses WebAssembly
  "style-src 'self' 'unsafe-inline' https://fonts.bunny.net", // Marp's Gaia theme
  "img-src 'self' blob: data: https:",
  "font-src 'self' data: https:",
  "connect-src 'self' https:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

// Builds only, because the dev server needs looser rules.
function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY },
        injectTo: 'head-prepend',
      },
    ],
  }
}

// Code languages kept for slides. Marp would otherwise add almost 200 of them.
const SLIDE_LANGUAGES = new Set([
  'bash', 'c', 'cpp', 'csharp', 'css', 'dart', 'diff', 'dockerfile', 'elixir', 'erlang', 'go',
  'graphql', 'haskell', 'ini', 'java', 'javascript', 'json', 'julia', 'kotlin', 'less', 'lua',
  'makefile', 'markdown', 'nginx', 'objectivec', 'perl', 'php', 'plaintext', 'powershell',
  'python', 'r', 'ruby', 'rust', 'scala', 'scss', 'shell', 'sql', 'swift', 'typescript', 'vim',
  'wasm', 'xml', 'yaml',
])

/**
 * Leaves out parts of Marp that slides do not use: maths, which is turned off, and rare
 * code languages, which then show as plain text. Builds only.
 */
function trimMarp(): Plugin {
  const EMPTY = '\0marp-empty'
  const NO_LANGUAGE = '\0marp-no-language'
  return {
    name: 'trim-marp',
    apply: 'build',
    enforce: 'pre',
    resolveId(id, importer) {
      if (!importer?.includes('marp-core')) return
      if (/^(mathjax-full|katex)(\/|$)/.test(id)) return EMPTY
      const language = /^highlight\.js\/lib\/languages\/(.+)$/.exec(id)?.[1]
      if (language && !SLIDE_LANGUAGES.has(language)) return NO_LANGUAGE
    },
    load(id) {
      if (id === EMPTY) return 'module.exports = {}'
      if (id === NO_LANGUAGE) return 'module.exports = () => ({ contains: [] })'
    },
  }
}

export default defineConfig({
  plugins: [vue(), tailwindcss(), contentSecurityPolicy(), trimMarp()],
})
