import { defineStore } from 'pinia'
import { ref } from 'vue'
import { get, set } from 'idb-keyval'

const KEY = 'recent-urls'
const MAX = 10

export interface RecentUrl {
  url: string
  openedAt: string
}

export const useRecentUrlsStore = defineStore('recentUrls', () => {
  const urls = ref<RecentUrl[]>([])
  const loaded = ref(false)

  async function load() {
    if (loaded.value) return
    const stored = await get<RecentUrl[]>(KEY)
    urls.value = stored ?? []
    loaded.value = true
  }

  async function add(url: string) {
    await load()
    const filtered = urls.value.filter((u) => u.url !== url)
    filtered.unshift({ url, openedAt: new Date().toISOString() })
    urls.value = filtered.slice(0, MAX)
    await set(KEY, urls.value)
  }

  async function remove(url: string) {
    await load()
    urls.value = urls.value.filter((u) => u.url !== url)
    await set(KEY, urls.value)
  }

  return { urls, load, add, remove }
})
