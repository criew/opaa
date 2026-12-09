import '@fontsource/barlow/400.css'
import '@fontsource/barlow/400-italic.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow/700.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { installPreloadErrorReload } from './preloadErrorReload'

installPreloadErrorReload()

/** Starts the mocks if enabled; resolves to whether this document renders the app. */
async function enableMocking(): Promise<boolean> {
  if (!import.meta.env.VITE_ENABLE_MOCKS) {
    return true
  }
  if (import.meta.env.MODE === 'prototype') {
    const { startPrototype } = await import('./mocks/prototype/startPrototype')
    return startPrototype()
  }
  const { startMockWorker } = await import('./mocks/browser')
  await startMockWorker()
  return true
}

enableMocking()
  .then((renderApp) => {
    if (!renderApp) return
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  })
  .catch((err) => console.error('Failed to start app:', err))
