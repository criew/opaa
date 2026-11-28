import { isOptionalChunkLoading } from '@/shared/utils/optionalChunk'
import { readStorage, writeStorage } from '@/shared/utils/storage'

const RELOADED_BUILD_KEY = 'opaa.preloadErrorReloadedBuild'

/**
 * After a deploy the old build's chunks are gone: the page reloads once per build (keyed by the
 * entry chunk URL) and swallows further events meanwhile. A repeat failure after that reload, or
 * storage that cannot remember it, goes to the error boundary - no reload loop.
 */
export function installPreloadErrorReload(
  target: Window = window,
  buildId: string = import.meta.url,
): () => void {
  let reloading = false
  const onPreloadError = (event: Event) => {
    if (reloading) {
      event.preventDefault()
      return
    }
    // an optional chunk has a fallback of its own; the page stays where it is
    if (isOptionalChunkLoading()) {
      return
    }
    if (readStorage(target.sessionStorage, RELOADED_BUILD_KEY) === buildId) {
      return
    }
    if (!writeStorage(target.sessionStorage, RELOADED_BUILD_KEY, buildId)) {
      return
    }
    reloading = true
    event.preventDefault()
    target.location.reload()
  }
  target.addEventListener('vite:preloadError', onPreloadError)
  return () => target.removeEventListener('vite:preloadError', onPreloadError)
}
