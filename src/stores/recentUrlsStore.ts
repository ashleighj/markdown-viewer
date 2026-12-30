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

  // IndexedDB cannot copy Vue's proxies, so save plain objects.
  async function save(next: RecentUrl[]) {
    const plain = next.map((u) => ({ ...u }))
    await set(KEY, plain)
    urls.value = plain
  }

  async function add(url: string) {
    await load()
    const filtered = urls.value.filter((u) => u.url !== url)
    filtered.unshift({ url, openedAt: new Date().toISOString() })
    await save(filtered.slice(0, MAX))
  }

  async function remove(url: string) {
    await load()
    await save(urls.value.filter((u) => u.url !== url))
  }

  return { urls, load, add, remove }
})
