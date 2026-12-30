import DOMPurify, { type Config } from 'dompurify'

// Markdown can come from any URL or repository, and this app holds handles to local
// folders. Every piece of rendered HTML must pass through here before it is shown.
// Add trusted markup (highlighted code, diagrams, blob: images) afterwards.

const FORBID_TAGS = [
  'style', 'form', 'iframe', 'object', 'embed', 'button', 'select', 'textarea', 'dialog',
]

const MARKDOWN: Config = { FORBID_TAGS, FORBID_ATTR: ['style'] }

// Marp writes backgrounds and image sizes as inline styles.
const SLIDE: Config = { FORBID_TAGS }

// Separate instances, because hooks apply to a whole instance.
const markdownPurifier = DOMPurify(window)
const slidePurifier = DOMPurify(window)

for (const purifier of [markdownPurifier, slidePurifier]) {
  // Task lists need checkboxes. Nothing needs other kinds of input.
  purifier.addHook('afterSanitizeAttributes', (node) => {
    if (node.nodeName !== 'INPUT') return
    node.setAttribute('type', 'checkbox')
    node.setAttribute('disabled', '')
  })
}

// Other classes could borrow the app's own styles, for example to cover the screen.
const ALLOWED_CLASS = /^(language-\S+|cell-(left|center|right)|task-list-item)$/
markdownPurifier.addHook('uponSanitizeAttribute', (_node, data) => {
  if (data.attrName !== 'class') return
  data.attrValue = data.attrValue.split(/\s+/).filter((c) => ALLOWED_CLASS.test(c)).join(' ')
  if (!data.attrValue) data.keepAttr = false
})

/** Returns a fragment that belongs to a separate document, so nothing in it loads yet. */
export function sanitizeMarkdown(html: string): DocumentFragment {
  return markdownPurifier.sanitize(html, { ...MARKDOWN, RETURN_DOM_FRAGMENT: true })!
}

export function sanitizeSlide(html: string): string {
  return slidePurifier.sanitize(html, SLIDE)
}
