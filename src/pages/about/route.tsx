import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useStoredState } from '../../lib/useStoredState.ts'
import timeLordLogo from './assets/gal1.png'
import profile from './assets/profile.jpg'
import tardisPhoto from './assets/superb-tardis-interior.jpg'
import {
  PROPS,
  ZONES,
  isZone,
  spotInfo,
  zoneById,
  type SpotId,
  type ZoneId,
} from './content.tsx'
import type { HoverTarget, TardisHandle } from './tardis/scene.ts'
import {
  TAKE_OFF_SECONDS,
  createRoomSound,
  type RoomSound,
} from './tardis/sound.ts'
import styles from './About.module.css'

// The TARDIS: a 3D console room, and the site's landing page. Each area of the room holds one part
// of the About page (see content.tsx). A text version covers browsers without
// WebGL and anyone who would rather read.

export function Component() {
  const [textOnly, setTextOnly] = useState(false)
  const [failed, setFailed] = useState(false)
  const onFail = useCallback(() => setFailed(true), [])
  // When the browser takes the GPU away, offer to rebuild the room: a new
  // key mounts a fresh one.
  const [attempt, setAttempt] = useState(0)
  const [lost, setLost] = useState(false)
  const onContextLost = useCallback(() => setLost(true), [])
  const restart = () => {
    setLost(false)
    setAttempt((n) => n + 1)
  }

  return (
    <>
      <title>TARDIS · HawsFun</title>
      {textOnly || failed ? (
        <TextVersion
          notice={
            failed
              ? 'The 3D console room could not start in this browser, so here is the text version.'
              : null
          }
          onBack={failed ? null : () => setTextOnly(false)}
        />
      ) : (
        <>
          <ConsoleRoom
            key={attempt}
            onTextOnly={() => setTextOnly(true)}
            onFail={onFail}
            onContextLost={onContextLost}
          />
          {lost && (
            <div className={styles.lostNotice} role="alert">
              <p>The console room lost its picture.</p>
              <button
                type="button"
                className={styles.primary}
                onClick={restart}
              >
                Restart the room
              </button>
              <button type="button" onClick={() => setTextOnly(true)}>
                Text version
              </button>
            </div>
          )}
        </>
      )}
    </>
  )
}

const NARROW = '(max-width: 760px)'

function ConsoleRoom({
  onTextOnly,
  onFail,
  onContextLost,
}: {
  onTextOnly: () => void
  onFail: () => void
  onContextLost: () => void
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const handleRef = useRef<TardisHandle | null>(null)
  const [ready, setReady] = useState(false)
  const [selected, setSelected] = useState<SpotId | null>(null)
  const selectedRef = useRef<SpotId | null>(null)
  const [hovered, setHovered] = useState<HoverTarget | null>(null)
  const navigate = useNavigate()
  // Back from the Defiant's transporter: say so.
  const location = useLocation()
  const [toast, setToast] = useState<string | null>(() =>
    (location.state as { from?: string } | null)?.from === 'defiant'
      ? 'Energized! Beamed back aboard the TARDIS. Welcome home.'
      : null,
  )

  // Sound is on unless the visitor turned it off on an earlier visit. It can
  // only start after a click, so the hum begins with the first one.
  const [muted, setMuted] = useStoredState(
    'hawsfun.tardis.muted',
    false,
    (value): value is boolean => typeof value === 'boolean',
  )
  const soundRef = useRef<RoomSound | null>(null)
  const mutedRef = useRef(muted)
  useEffect(() => {
    const sound = createRoomSound(mutedRef.current)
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
  const toggleSound = () => {
    soundRef.current?.start()
    setMuted(!muted)
  }

  // Zoom in on an area or a prop, and open its panel.
  const select = useCallback((spot: SpotId) => {
    setSelected(spot)
    selectedRef.current = spot
    handleRef.current?.focus(spot)
    const sound = soundRef.current
    sound?.start()
    // Every area and prop has a sound of its own.
    sound?.play(spot)
  }, [])

  // Back to the slowly turning view of the whole room.
  const close = useCallback(() => {
    if (!selectedRef.current) return
    setSelected(null)
    selectedRef.current = null
    handleRef.current?.focus('overview')
    soundRef.current?.play('close')
  }, [])

  // Leaving the room after a short effect. Only one at a time, and none
  // after the room has gone (say, the visitor pressed Back meanwhile).
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const leaveAfter = useCallback(
    (path: string, ms: number) => {
      if (leaveTimer.current) return false
      leaveTimer.current = setTimeout(() => navigate(path), ms)
      return true
    },
    [navigate],
  )
  useEffect(
    () => () => {
      if (leaveTimer.current) clearTimeout(leaveTimer.current)
      leaveTimer.current = null
    },
    [],
  )

  // The arcade's Start button: play the jingle, then go to the games.
  const pressStart = useCallback(() => {
    if (!leaveAfter('/games', 450)) return
    soundRef.current?.start()
    soundRef.current?.play('arcadeStart')
  }, [leaveAfter])

  // Out through the open doors to the site's main menu.
  const exitToMenu = useCallback(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!leaveAfter('/home', reduced.matches ? 300 : 1500)) return
    setSelected(null)
    selectedRef.current = null
    handleRef.current?.focus('exit')
    soundRef.current?.start()
    soundRef.current?.play('exit')
  }, [leaveAfter])

  // The room fills the screen: hide the site header while it is open.
  useEffect(() => {
    document.body.dataset.immersive = ''
    return () => {
      delete document.body.dataset.immersive
    }
  }, [])

  // Pulling the lever takes off, and lands on the bridge of a starship.
  const takeOff = useCallback(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const ms = reduced.matches ? 1200 : (TAKE_OFF_SECONDS - 0.6) * 1000
    if (!leaveAfter('/defiant', ms)) return
    handleRef.current?.takeOff()
    soundRef.current?.start()
    soundRef.current?.play('takeOff')
    setToast('Dematerialising… the coordinates are going haywire!')
  }, [leaveAfter])

  // Fill the window below the site header, however tall the header wraps.
  const stageRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const fit = () => {
      const top = stage.getBoundingClientRect().top + window.scrollY
      stage.style.setProperty('--stage-top', `${top}px`)
    }
    // The header grows when its pixel font loads or its links wrap.
    const observer = new ResizeObserver(fit)
    observer.observe(document.body)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    let handle: TardisHandle | null = null
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    import('./tardis/scene.ts')
      .then(({ startTardis }) => {
        if (cancelled) return
        handle = startTardis(host, {
          reducedMotion,
          onHover: setHovered,
          onError: (error) => {
            console.error(error)
            onFail()
          },
          onContextLost,
          // Clicking empty space steps back out of a zoomed-in spot.
          onBackground: close,
          onSelect: (target) => {
            if (target === 'lever') takeOff()
            else if (target === 'exit') {
              // The way out only works once the doors are open.
              if (selectedRef.current === 'doors') exitToMenu()
              else select('doors')
            } else if (target === 'arcadeStart') {
              // Start only works once the arcade is zoomed in.
              if (selectedRef.current === 'arcade') pressStart()
              else select('arcade')
            } else select(target)
          },
        })
        handleRef.current = handle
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
  }, [onFail, onContextLost, select, close, takeOff, pressStart, exitToMenu])

  // Shift the 3D view so the zoomed-in spot stays visible beside (or above)
  // the panel.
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

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(id)
  }, [toast])

  const moveTip = (event: PointerEvent) => {
    const tip = tipRef.current
    const host = hostRef.current
    if (!tip || !host) return
    const rect = host.getBoundingClientRect()
    tip.style.transform = `translate(${event.clientX - rect.left + 16}px, ${
      event.clientY - rect.top + 18
    }px)`
  }

  const info = selected ? spotInfo(selected) : null
  const prop = selected && !isZone(selected) ? PROPS[selected] : null

  const label = (spot: SpotId) => {
    const { place, title } = spotInfo(spot)
    return `${place}: ${title}`
  }
  const hoverLabel =
    hovered === 'room'
      ? 'Click to step back and look around'
      : hovered === 'lever'
        ? 'The Take-off Lever: give it a pull'
        : hovered === 'exit'
          ? selected === 'doors'
            ? 'Step outside: back to the main menu'
            : label('doors')
          : hovered === 'arcadeStart'
            ? selected === 'arcade'
              ? 'Start: play my games'
              : label('arcade')
            : hovered
              ? label(hovered)
              : null

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      onPointerMove={moveTip}
      // The first click anywhere lets the hum start.
      onPointerDown={() => soundRef.current?.start()}
    >
      <div ref={hostRef} className={styles.canvasHost} />

      {!ready && (
        <p className={styles.loading} role="status">
          Warming up the time rotor…
        </p>
      )}

      <div
        ref={tipRef}
        className={styles.tip}
        hidden={!hoverLabel}
        aria-hidden="true"
      >
        {hoverLabel}
      </div>

      <div className={styles.topButtons}>
        <button
          type="button"
          aria-pressed={!muted}
          onClick={toggleSound}
          title={muted ? 'Turn sound on' : 'Turn sound off'}
        >
          {muted ? '🔇 Sound off' : '🔊 Sound on'}
        </button>
        <button type="button" onClick={onTextOnly}>
          Text version
        </button>
      </div>

      {selected && info && (
        <aside
          ref={panelRef}
          className={`${styles.panel} ${prop ? styles.panelCompact : ''}`}
          aria-labelledby="spot-title"
          key={selected}
        >
          <header className={styles.panelHead}>
            <p className={styles.kicker}>{info.place}</p>
            <h2 id="spot-title" ref={headingRef} tabIndex={-1}>
              {info.title}
            </h2>
            <button
              type="button"
              className={styles.close}
              onClick={close}
              title="Or click anywhere in the room, or press Esc"
            >
              <span aria-hidden="true">↩</span> Look around
            </button>
          </header>
          <div className={styles.panelBody}>
            {prop ? (
              <>
                <p>{prop.caption}</p>
                {prop.link && (
                  <button
                    type="button"
                    className={styles.primary}
                    onClick={pressStart}
                  >
                    Press Start
                  </button>
                )}
              </>
            ) : (
              <>
                {zoneById(selected as ZoneId).body}
                {selected === 'doors' && (
                  <button
                    type="button"
                    className={styles.primary}
                    onClick={exitToMenu}
                  >
                    Step outside to the main menu
                  </button>
                )}
              </>
            )}
          </div>
        </aside>
      )}

      <p
        className={`${styles.toast} ${selected ? styles.besidePanel : ''}`}
        role="status"
        hidden={!toast}
      >
        {toast}
      </p>
    </div>
  )
}

function TextVersion({
  notice,
  onBack,
}: {
  notice: string | null
  onBack: (() => void) | null
}) {
  return (
    <div
      className={styles.textPage}
      style={{ backgroundImage: `url(${tardisPhoto})` }}
    >
      <header className={styles.textHead}>
        <img
          src={timeLordLogo}
          alt="Time Lord Logo"
          className={styles.introLogo}
        />
        <div>
          <p className={styles.kicker}>TARDIS</p>
          <h1 className={styles.introName}>Steven Haws</h1>
        </div>
        <img src={profile} alt="Steven" className={styles.textPortrait} />
        {onBack && (
          <button type="button" className={styles.primary} onClick={onBack}>
            Back to the console room
          </button>
        )}
      </header>
      {notice && <p className={styles.notice}>{notice}</p>}
      {ZONES.map((zone) => (
        <section
          key={zone.id}
          className={styles.textSection}
          aria-labelledby={`text-${zone.id}`}
        >
          <h2 id={`text-${zone.id}`}>{zone.title}</h2>
          {zone.body}
        </section>
      ))}
    </div>
  )
}
