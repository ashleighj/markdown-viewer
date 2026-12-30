/**
 * Marp marks headings to stretch across the slide, and code to shrink until it fits.
 * Its own script for this does not run here, so size them ourselves.
 */
export function fitText(slide: Element) {
  for (const el of slide.querySelectorAll<HTMLElement>('[data-auto-scaling]')) {
    el.style.removeProperty('font-size')
    const text = document.createRange()
    text.selectNodeContents(el)
    const available = el.clientWidth - padding(el)
    if (available <= 0) continue

    el.style.whiteSpace = el.tagName === 'PRE' ? 'pre' : 'nowrap'
    // Rectangles are in screen pixels, so undo the scale of the slide
    const scale = el.getBoundingClientRect().width / el.offsetWidth
    const wanted = text.getBoundingClientRect().width / scale
    const factor = available / wanted
    const shrinkOnly = el.dataset.autoScaling === 'downscale-only'
    if (!Number.isFinite(factor) || (shrinkOnly && factor >= 1)) {
      el.style.removeProperty('white-space')
      continue
    }
    const size = parseFloat(getComputedStyle(el).fontSize)
    el.style.setProperty('font-size', `${size * factor * 0.99}px`, 'important')
  }
}

function padding(el: Element): number {
  const style = getComputedStyle(el)
  return parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
}
