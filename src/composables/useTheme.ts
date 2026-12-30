import { computed, ref, watchEffect } from 'vue'

export const THEMES = ['system', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

const saved = localStorage.getItem('theme') as Theme
const theme = ref<Theme>(THEMES.includes(saved) ? saved : 'system')
const system = window.matchMedia('(prefers-color-scheme: dark)')
const systemIsDark = ref(system.matches)
system.addEventListener('change', (e) => { systemIsDark.value = e.matches })

const isDark = computed(() => (theme.value === 'system' ? systemIsDark.value : theme.value === 'dark'))

watchEffect(() => {
  document.documentElement.classList.toggle('dark', isDark.value)
  localStorage.setItem('theme', theme.value)
}, { flush: 'sync' })

/** The colours in dark mode are in style.css. */
export const useTheme = () => ({ theme, isDark })
