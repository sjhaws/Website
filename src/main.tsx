import '@fontsource/press-start-2p'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createPath } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { reloadForNewVersion } from './lib/newVersion.ts'
import { router } from './router.tsx'
import './styles/global.css'

// A page's code files can vanish under an open tab when a new version is
// deployed. Vite reports that here: reload to pick up the new version.
// The failure happens before the address changes, so load the page the
// visitor was heading to, not the one they're leaving.
window.addEventListener('vite:preloadError', (event) => {
  const heading = router.state.navigation.location
  const load = heading
    ? () => window.location.assign(createPath(heading))
    : undefined
  if (reloadForNewVersion(undefined, load)) event.preventDefault()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
