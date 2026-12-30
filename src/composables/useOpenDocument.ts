import { isNavigationFailure, NavigationFailureType, useRouter } from 'vue-router'
import { useViewerStore } from '../stores/viewerStore'
import { fileRoute, urlRoute } from './paths'

/** Opens a document by going to its address. If it is already open, loads it again. */
export function useOpenDocument() {
  const router = useRouter()
  const viewer = useViewerStore()

  async function go(to: ReturnType<typeof fileRoute> | ReturnType<typeof urlRoute>) {
    const failure = await router.push(to)
    if (isNavigationFailure(failure, NavigationFailureType.duplicated)) {
      viewer.jumps++
      await viewer.reload()
    }
  }

  return {
    openFile: (workspaceId: string, path: string, line?: number) =>
      go(fileRoute(workspaceId, path, undefined, line)),
    openUrl: (url: string) => go(urlRoute(url)),
  }
}
