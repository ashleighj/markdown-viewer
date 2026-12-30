import { onMounted, onUnmounted, type Ref } from 'vue'

/**
 * Keyboard use of the file tree: one Tab stop, then arrow keys. Items are
 * role="treeitem" with aria-level, in the order they appear.
 */
export function useTreeKeys(tree: Ref<HTMLElement | null>) {
  const items = () => [...(tree.value?.querySelectorAll<HTMLElement>('[role=treeitem]') ?? [])]
  let observer: MutationObserver | null = null

  /** Makes one item the Tab stop. Files come and go, so the last one may be gone. */
  function setTabStop(chosen?: HTMLElement) {
    const all = items()
    const stop =
      chosen ??
      all.find((el) => el.tabIndex === 0) ??
      all.find((el) => el.getAttribute('aria-selected') === 'true') ??
      all[0]
    for (const el of all) {
      const value = el === stop ? 0 : -1
      if (el.tabIndex !== value) el.tabIndex = value
    }
  }

  function onFocusIn(e: FocusEvent) {
    const item = (e.target as Element).closest<HTMLElement>('[role=treeitem]')
    if (item) setTabStop(item)
  }

  function onKeydown(e: KeyboardEvent) {
    const item = e.target as HTMLElement
    if (item.getAttribute('role') !== 'treeitem' || e.metaKey || e.ctrlKey || e.altKey) return
    const all = items()
    const at = all.indexOf(item)
    const expanded = item.getAttribute('aria-expanded')
    const level = (el: HTMLElement) => Number(el.getAttribute('aria-level'))
    let next: HTMLElement | undefined

    if (e.key === 'F10' && e.shiftKey) {
      const box = item.getBoundingClientRect()
      item.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: box.left + 24, clientY: box.bottom })
      )
    } else if (e.key === 'Enter' || e.key === ' ') item.click()
    else if (e.key === 'ArrowDown') next = all[at + 1]
    else if (e.key === 'ArrowUp') next = all[at - 1]
    else if (e.key === 'Home') next = all[0]
    else if (e.key === 'End') next = all.at(-1)
    else if (e.key === 'ArrowRight') {
      if (expanded === 'false') item.click()
      else if (expanded === 'true' && all[at + 1] && level(all[at + 1]) > level(item)) next = all[at + 1]
    } else if (e.key === 'ArrowLeft') {
      if (expanded === 'true') item.click()
      else next = all.slice(0, at).reverse().find((el) => level(el) < level(item))
    } else return

    e.preventDefault()
    next?.focus()
  }

  onMounted(() => {
    setTabStop()
    observer = new MutationObserver(() => setTabStop())
    observer.observe(tree.value!, { childList: true, subtree: true })
  })
  onUnmounted(() => observer?.disconnect())

  return { onFocusIn, onKeydown }
}
