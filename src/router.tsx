import { Navigate, createBrowserRouter } from 'react-router'
import { SiteLayout } from './layouts/SiteLayout.tsx'
import { ErrorPage } from './pages/ErrorPage.tsx'
import { GamesPage } from './pages/GamesPage.tsx'
import { HomePage } from './pages/HomePage.tsx'
import { NotFoundPage } from './pages/NotFoundPage.tsx'

// The TARDIS (the 3D console room) is the landing page, and the main menu
// lives at /home. Each game, the Sandbox, the TARDIS and the privacy policy
// load their code only when opened.
export const router = createBrowserRouter([
  {
    element: <SiteLayout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, lazy: () => import('./pages/about/route.tsx') },
      { path: 'home', element: <HomePage /> },
      { path: 'games', element: <GamesPage /> },
      {
        path: 'games/apostle-flashcards',
        lazy: () => import('./games/apostle-flashcards/route.tsx'),
      },
      {
        path: 'games/resistor-challenge',
        lazy: () => import('./games/resistor-challenge/route.tsx'),
      },
      {
        path: 'games/battleship',
        lazy: () => import('./games/battleship/route.tsx'),
      },
      {
        path: 'games/memory-game',
        lazy: () => import('./games/memory-game/route.tsx'),
      },
      {
        path: 'games/rock-paper-scissors',
        lazy: () => import('./games/rock-paper-scissors/route.tsx'),
      },
      {
        path: 'games/retro-dungeon-crawler',
        lazy: () => import('./games/retro-dungeon-crawler/route.tsx'),
      },
      {
        path: 'games/carmen-racing',
        lazy: () => import('./games/carmen-racing/route.tsx'),
      },
      {
        path: 'games/i-nephi',
        lazy: () => import('./games/i-nephi/route.tsx'),
      },
      {
        path: 'games/jaredite-barges',
        lazy: () => import('./games/jaredite-barges/route.tsx'),
      },
      { path: 'fun', lazy: () => import('./pages/sandbox/route.tsx') },
      // Where the TARDIS's take-off lever lands: a puzzle on a starship.
      { path: 'defiant', lazy: () => import('./pages/defiant/route.tsx') },
      // The TARDIS used to live here; keep old links working.
      { path: 'about', element: <Navigate to="/" replace /> },
      {
        path: 'privacy/i-nephi',
        lazy: () => import('./pages/privacy/i-nephi.tsx'),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
