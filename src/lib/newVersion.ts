// After a new deploy, a tab that was already open still asks for the old
// version's code files, which no longer exist. The fix is to reload the page,
// which picks up the new version. These helpers spot that failure and reload,
// at most once every so often, so a real outage can't cause a reload loop.

const KEY = 'hawsfun.reloadedForNewVersion'
const QUIET_MS = 30_000

/** True when an error looks like a code file that failed to load. */
export function isStaleCodeError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : ''
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Failed to fetch module/i.test(
    message,
  )
}

/**
 * Claims the one reload allowed every 30 seconds. Returns false if a reload
 * already happened recently, or storage is blocked (so no loop is possible).
 */
export function claimReload(
  storage: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage,
  now = Date.now(),
): boolean {
  try {
    const last = Number(storage.getItem(KEY))
    if (last && now - last < QUIET_MS) return false
    storage.setItem(KEY, String(now))
    return true
  } catch {
    return false
  }
}

/** Reloads to pick up the new version, if allowed. Returns whether it did. */
export function reloadForNewVersion(
  storage: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage,
  reload: () => void = () => window.location.reload(),
  now = Date.now(),
): boolean {
  if (!claimReload(storage, now)) return false
  reload()
  return true
}
