import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from 'react'
import { useNavigate } from 'react-router'
import { useStoredState } from '../../lib/useStoredState.ts'
import type { BridgeHandle, BridgeHover, BridgeState } from './bridge/scene.ts'
import { createBridgeAudio, type BridgeAudio } from './bridge/sound.ts'
import { StationPanel } from './panels.tsx'
import { STATIONS, STATION_ORDER } from './stations.ts'
import {
  canEnergize,
  hasLock,
  hasPower,
  newPuzzle,
  reduce,
  type Action,
  type Puzzle,
  type StationId,
} from './puzzle.ts'
import styles from './Defiant.module.css'

// The bridge of the U.S.S. Defiant, where the TARDIS's take-off lever lands
// the visitor. The ship is dark; they work its stations (see puzzle.ts) until
// the transporter can beam them back to the TARDIS. The station panels are
// ordinary HTML, so the puzzle still works if the 3D view can't start.

const NARROW = '(max-width: 760px)'
/** How long the beam-out lasts before the TARDIS appears. */
const BEAM_MS = 2800

/** What the 3D room shows of the puzzle. */
function roomState(puzzle: Puzzle): BridgeState {
  return {
    power: hasPower(puzzle),
    breakers: puzzle.breakers,
    scanned: puzzle.scanned,
    lock: hasLock(puzzle),
    shieldsDown: puzzle.shieldsDown,
    ready: canEnergize(puzzle),
  }
}

export function Component() {
  const [failed, setFailed] = useState(false)
  const onFail = useCallback(() => setFailed(true), [])
  const [attempt, setAttempt] = useState(0)
  const [lost, setLost] = useState(false)
  const onContextLost = useCallback(() => setLost(true), [])
  return (
    <>
      <title>U.S.S. Defiant · HawsFun</title>
      <Bridge
        key={attempt}
        flat={failed}
        onFail={onFail}
        onContextLost={onContextLost}
      />
      {lost && !failed && (
        <div className={styles.lostNotice} role="alert">
          <p>The bridge lost its picture.</p>
          <button
            type="button"
            className={styles.lcarsButton}
            onClick={() => {
              setLost(false)
              setAttempt((n) => n + 1)
            }}
          >
            Restart the view
          </button>
          <button type="button" onClick={() => setFailed(true)}>
            Carry on without 3D
          </button>
        </div>
      )}
    </>
  )
}

function Bridge({
  flat,
  onFail,
  onContextLost,
}: {
  /** No 3D: the stations are listed as buttons instead. */
  flat: boolean
  onFail: () => void
  onContextLost: () => void
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const handleRef = useRef<BridgeHandle | null>(null)
  const [ready, setReady] = useState(false)
  const [selected, setSelected] = useState<StationId | null>(null)
  const [hovered, setHovered] = useState<BridgeHover | null>(null)
  const [briefing, setBriefing] = useState(true)
  const [beaming, setBeaming] = useState(false)
  const navigate = useNavigate()

  const [puzzle, setPuzzle] = useState<Puzzle>(() => newPuzzle())
  const puzzleRef = useRef(puzzle)

  // Sound follows the TARDIS's setting.
  const [muted, setMuted] = useStoredState(
    'hawsfun.tardis.muted',
    false,
    (value): value is boolean => typeof value === 'boolean',
  )
  const soundRef = useRef<BridgeAudio | null>(null)
  const mutedRef = useRef(muted)
  useEffect(() => {
    const sound = createBridgeAudio(mutedRef.current)
    soundRef.current = sound
    return () => {
      sound.dispose()
      soundRef.current = null
    }
  }, [])
  useEffect(() => {
    mutedRef.current = muted
    soundRef.current?.setMuted(muted)
  }, [muted])
  const play = (name: Parameters<BridgeAudio['play']>[0]) => {
    soundRef.current?.start()
    soundRef.current?.play(name)
  }

  // The bridge fills the screen: hide the site header while it is open.
  useEffect(() => {
    document.body.dataset.immersive = ''
    return () => {
      delete document.body.dataset.immersive
    }
  }, [])

  // Kept in step with selected, for the 3D view's clicks.
  const selectedRef = useRef<StationId | null>(null)
  useEffect(() => {
    selectedRef.current = selected
  }, [selected])

  const select = useCallback((station: StationId) => {
    selectedRef.current = station
    setSelected(station)
    setBriefing(false)
    handleRef.current?.focus(station)
    soundRef.current?.start()
    soundRef.current?.play('select')
  }, [])
  // Back to the view of the whole bridge.
  const close = useCallback(() => {
    if (!selectedRef.current) return
    selectedRef.current = null
    setSelected(null)
    handleRef.current?.focus('overview')
    soundRef.current?.play('close')
  }, [])

  // Leaving after the beam-out; cancelled if the page goes first.
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (leaveTimer.current) clearTimeout(leaveTimer.current)
    },
    [],
  )

  // Every control goes through here: apply the rule, then sound it out.
  const act = (action: Action) => {
    const before = puzzleRef.current
    const after = reduce(before, action)
    puzzleRef.current = after
    setPuzzle(after)
    switch (action.type) {
      case 'diagnose':
        play('diagnose')
        break
      case 'toggle':
        if (after.trips > before.trips) play('overload')
        else if (!hasPower(before) && hasPower(after)) play('powerUp')
        else play('switch')
        break
      case 'scan':
        if (after.scanned && !before.scanned) play('scan')
        break
      case 'adjust':
        play(!hasLock(before) && hasLock(after) ? 'select' : 'dial')
        break
      case 'key':
      case 'clear':
        play('key')
        break
      case 'enter':
        play(after.shieldsDown ? 'shieldsDown' : 'denied')
        break
      case 'energize':
        if (!after.energized || leaveTimer.current) break
        play('energize')
        setSelected(null)
        setBeaming(true)
        leaveTimer.current = setTimeout(
          () => navigate('/', { state: { from: 'defiant' } }),
          window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 600
            : BEAM_MS,
        )
        break
    }
  }

  // The room shows the puzzle's progress.
  useEffect(() => {
    handleRef.current?.setState(roomState(puzzle))
  }, [puzzle])

  // Landing: the TARDIS's wheeze as the bridge fades in. Sound needs an
  // earlier click on the page (the lever, coming from the TARDIS).
  useEffect(() => {
    if (!navigator.userActivation?.hasBeenActive) return
    soundRef.current?.start()
    soundRef.current?.play('arrive')
  }, [])

  // Start the 3D bridge.
  useEffect(() => {
    if (flat) return
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    let handle: BridgeHandle | null = null
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    import('./bridge/scene.ts')
      .then(({ startBridge }) => {
        if (cancelled) return
        handle = startBridge(host, {
          reducedMotion,
          onHover: setHovered,
          onSelect: select,
          // Clicking empty space steps back out of a station.
          onBackground: close,
          onError: (error) => {
            console.error(error)
            onFail()
          },
          onContextLost,
        })
        handleRef.current = handle
        // A new room starts dark with every breaker open: catch it up with
        // the puzzle so far (it can be rebuilt mid-game, say after a code
        // update while the page is open).
        handle.setState(roomState(puzzleRef.current))
        setReady(true)
      })
      .catch((error: unknown) => {
        console.error(error)
        if (!cancelled) onFail()
      })
    return () => {
      cancelled = true
      handle?.stop()
      handleRef.current = null
    }
  }, [flat, onFail, onContextLost, select, close])

  // Shift the 3D view so the station stays visible beside the panel.
  useLayoutEffect(() => {
    const panel = panelRef.current
    const handle = handleRef.current
    if (!handle) return
    if (!selected || !panel) {
      handle.setInset(0, 0)
      return
    }
    const update = () => {
      const narrow = window.matchMedia(NARROW).matches
      handle.setInset(
        narrow ? 0 : panel.offsetWidth + 24,
        narrow ? panel.offsetHeight : 0,
      )
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(panel)
    return () => observer.disconnect()
  }, [selected, ready])

  useEffect(() => {
    if (selected) headingRef.current?.focus()
  }, [selected])

  useEffect(() => {
    if (!selected) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, close])

  const moveTip = (event: PointerEvent) => {
    const tip = tipRef.current
    const host = hostRef.current
    if (!tip || !host) return
    const rect = host.getBoundingClientRect()
    tip.style.transform = `translate(${event.clientX - rect.left + 16}px, ${
      event.clientY - rect.top + 18
    }px)`
  }

  const power = hasPower(puzzle)
  const lock = hasLock(puzzle)
  const status: [string, boolean][] = [
    ['Power', power],
    ['Lock', lock],
    ['Shields down', puzzle.shieldsDown],
  ]

  return (
    <div
      className={`${styles.stage} ${flat ? styles.flat : ''}`}
      onPointerMove={moveTip}
      onPointerDown={() => soundRef.current?.start()}
    >
      <div ref={hostRef} className={styles.canvasHost} />
      <div className={styles.arrive} aria-hidden="true" />

      {!ready && !flat && (
        <p className={styles.loading} role="status">
          Materializing…
        </p>
      )}

      <div
        ref={tipRef}
        className={styles.tip}
        hidden={!hovered || flat}
        aria-hidden="true"
      >
        {hovered === 'room'
          ? 'Click to step back and look around'
          : hovered && `${STATIONS[hovered].place}: ${STATIONS[hovered].title}`}
      </div>

      <header className={styles.hud}>
        <p className={styles.shipName}>
          U.S.S. Defiant <span>NX-74205</span>
        </p>
        <ul className={styles.status} aria-label="Ship status">
          {status.map(([label, on]) => (
            <li key={label} className={on ? styles.on : ''}>
              {label}
              <span className={styles.visuallyHidden}>
                {on ? ': done' : ': not yet'}
              </span>
            </li>
          ))}
        </ul>
      </header>

      <div className={styles.topButtons}>
        <button
          type="button"
          aria-pressed={!muted}
          onClick={() => {
            soundRef.current?.start()
            setMuted(!muted)
          }}
        >
          {muted ? '🔇 Sound off' : '🔊 Sound on'}
        </button>
      </div>

      {/* Every station as a button: shown when there's no 3D view, and
          for keyboards always (they appear on focus). */}
      <nav
        className={`${styles.stations} ${flat ? styles.stationsShown : ''}`}
        aria-label="Bridge stations"
      >
        {STATION_ORDER.map((id) => (
          <button
            key={id}
            type="button"
            aria-current={selected === id ? 'true' : undefined}
            onClick={() => select(id)}
          >
            {STATIONS[id].place}
          </button>
        ))}
      </nav>

      {briefing && !beaming && (
        <section className={styles.briefing} aria-labelledby="briefing-title">
          <h1 id="briefing-title">Wrong turn in time and space</h1>
          <p>
            The TARDIS has landed on the bridge of the U.S.S. Defiant, and the
            ship is running on emergency power.
          </p>
          <p>
            Bring its systems back online, station by station, then beam back to
            the TARDIS from the captain's chair.
            {flat
              ? ' Choose a station to work it.'
              : ' Click a station to work it.'}
          </p>
          <button
            type="button"
            className={styles.lcarsButton}
            onClick={() => setBriefing(false)}
          >
            Acknowledged
          </button>
        </section>
      )}

      {selected && (
        <aside
          ref={panelRef}
          className={styles.panel}
          aria-labelledby="station-title"
          key={selected}
        >
          <header className={styles.panelHead}>
            <p className={styles.kicker}>{STATIONS[selected].place}</p>
            <h2 id="station-title" ref={headingRef} tabIndex={-1}>
              {STATIONS[selected].title}
            </h2>
            <button
              type="button"
              className={styles.close}
              onClick={close}
              title="Or click anywhere on the bridge, or press Esc"
            >
              <span aria-hidden="true">↩</span> Look around
            </button>
          </header>
          <div className={styles.panelBody}>
            <StationPanel station={selected} puzzle={puzzle} act={act} />
          </div>
        </aside>
      )}

      {beaming && (
        <div className={styles.beam} role="status">
          <span className={styles.visuallyHidden}>
            Energizing. Beaming back to the TARDIS…
          </span>
        </div>
      )}
    </div>
  )
}
