// Phaser leaves a few things behind when a game is destroyed: the document
// visibilitychange listener and the window.onblur / onfocus handlers it sets
// when it starts. Each one holds the old game, so every visit to a Phaser game
// kept the last one in memory. Wrap the game's creation in withoutLeftovers()
// and call the cleanup it returns after destroying the game.

type Listener = [
  string,
  EventListenerOrEventListenerObject,
  boolean | AddEventListenerOptions | undefined,
]

export function withoutLeftovers<T>(create: () => T): [T, () => void] {
  const added: Listener[] = []
  const blurBefore = window.onblur
  const focusBefore = window.onfocus

  // Phaser adds its listener once its textures have loaded, a moment after
  // the game is created, so watch document.addEventListener until it does
  // (or the game is stopped first).
  const hadOwn = Object.hasOwn(document, 'addEventListener')
  const original = document.addEventListener
  let watching = true
  const stopWatching = () => {
    if (!watching) return
    watching = false
    if (hadOwn) document.addEventListener = original
    else delete (document as Partial<Document>).addEventListener
  }
  document.addEventListener = function (
    this: Document,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) {
    original.call(
      this,
      type,
      listener as EventListenerOrEventListenerObject,
      options,
    )
    if (listener && type.endsWith('visibilitychange')) {
      added.push([type, listener, options])
      stopWatching()
    }
  } as typeof document.addEventListener

  let value: T
  try {
    value = create()
  } catch (error) {
    stopWatching()
    throw error
  }

  return [
    value,
    () => {
      stopWatching()
      for (const [type, listener, options] of added) {
        document.removeEventListener(type, listener, options)
      }
      added.length = 0
      // Phaser sets these right after its listener.
      if (window.onblur !== blurBefore) window.onblur = blurBefore
      if (window.onfocus !== focusBefore) window.onfocus = focusBefore
    },
  ]
}
