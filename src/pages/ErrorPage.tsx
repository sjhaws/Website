import { isRouteErrorResponse, useRouteError } from 'react-router'
import { LostPage } from './LostPage.tsx'

// Shown instead of the whole site when a page crashes or fails to load, so it
// can't rely on the site layout, and its button does a full page load.
export function ErrorPage() {
  const error = useRouteError()
  // A 404 from the router is just a wrong address: no detail needed.
  if (isRouteErrorResponse(error) && error.status === 404) {
    return <LostPage reload />
  }
  const detail = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Oops, sorry, we have some unregistered gremlins in the system. Please try again.'
  return <LostPage reload detail={detail} />
}
