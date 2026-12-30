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

export default defineConfig({
  plugins: [vue(), tailwindcss(), contentSecurityPolicy()],
})
