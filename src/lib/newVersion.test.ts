import { describe, expect, it, vi } from 'vitest'
import { isStaleCodeError, reloadForNewVersion } from './newVersion.ts'

const memoryStorage = () => {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  }
}

describe('isStaleCodeError', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://x/assets/a.js',
    'Importing a module script failed.',
    'error loading dynamically imported module',
    'Unable to preload CSS for /assets/b.css',
  ])('spots %s', (message) => {
    expect(isStaleCodeError(new Error(message))).toBe(true)
  })

  it('ignores other errors', () => {
    expect(isStaleCodeError(new Error('x is undefined'))).toBe(false)
    expect(isStaleCodeError(null)).toBe(false)
  })
})

describe('reloadForNewVersion', () => {
  it('reloads once, then not again within 30 seconds', () => {
    const storage = memoryStorage()
    const reload = vi.fn()
    expect(reloadForNewVersion(storage, reload, 1_000_000)).toBe(true)
    expect(reloadForNewVersion(storage, reload, 1_010_000)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(reloadForNewVersion(storage, reload, 1_040_000)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it("doesn't reload when storage is blocked", () => {
    const reload = vi.fn()
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {},
    }
    expect(reloadForNewVersion(blocked, reload)).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})
