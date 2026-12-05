import { useEffect } from 'react'
import { isRouteErrorResponse, useRouteError } from 'react-router'
import { claimReload, isStaleCodeError } from '../lib/newVersion.ts'
import { LostPage } from './LostPage.tsx'

// Whether to reload for each error, decided once, so React's repeat renders
// agree with each other.
const reloadFor = new WeakMap<object, boolean>()
const shouldReload = (error: unknown) => {
  if (!isStaleCodeError(error) || typeof error !== 'object' || !error) {
    return false
  }
  let decision = reloadFor.get(error)
  if (decision === undefined) {
    decision = claimReload()
    reloadFor.set(error, decision)
  }
  return decision
}

// Shown instead of the whole site when a page crashes or fails to load, so it
// can't rely on the site layout, and its button does a full page load.
export function ErrorPage() {
  const error = useRouteError()
  // A page whose code vanished in a new deploy: reload this same address to
  // get the new version (at most once in a while, so it can't loop).
  const reloading = shouldReload(error)
  useEffect(() => {
    if (reloading) window.location.reload()
  }, [reloading])

  if (reloading) {
    return (
      <p role="status" style={{ textAlign: 'center', marginTop: 80 }}>
        Loading the latest version…
      </p>
    )
  }
  // A 404 from the router is just a wrong address: no detail needed.
  if (isRouteErrorResponse(error) && error.status === 404) {
    return <LostPage reload />
  }
  const detail = isStaleCodeError(error)
    ? 'This page could not load. Please check your connection and try again.'
    : isRouteErrorResponse(error)
      ? `${error.status} ${error.statusText}`
      : error instanceof Error
        ? error.message
        : 'Oops, sorry, we have some unregistered gremlins in the system. Please try again.'
  return <LostPage reload detail={detail} />
}
