import { onMounted, onUnmounted } from 'vue'

const INTERVAL = 2_000

/** Runs `check` every two seconds while the tab is visible, and on returning to it. */
export function useLiveRefresh(check: () => void) {
  let timer = 0
  const checkIfVisible = () => { if (!document.hidden) check() }

  onMounted(() => {
    timer = window.setInterval(checkIfVisible, INTERVAL)
    document.addEventListener('visibilitychange', checkIfVisible)
    window.addEventListener('focus', checkIfVisible)
  })
  onUnmounted(() => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', checkIfVisible)
    window.removeEventListener('focus', checkIfVisible)
  })
}
