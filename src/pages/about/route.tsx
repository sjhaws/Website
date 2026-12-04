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
import timeLordLogo from './assets/gal1.png'
import profile from './assets/profile.jpg'
import tardisPhoto from './assets/superb-tardis-interior.jpg'
import { PROPS, ZONES, isZone, zoneById, type ZoneId } from './content.tsx'
import type { SceneTarget, TardisHandle } from './tardis/scene.ts'
import {
  TAKE_OFF_SECONDS,
  createRoomSound,
  type RoomSound,
} from './tardis/sound.ts'
import styles from './About.module.css'

// Behind the Curtain: a 3D console room. Each area of the room holds one part
// of the About page (see content.tsx). A text version covers browsers without
// WebGL and anyone who would rather read.

export function Component() {
  const [textOnly, setTextOnly] = useState(false)
  const [failed, setFailed] = useState(false)
  const onFail = useCallback(() => setFailed(true), [])

  return (
    <>
      <title>Behind the Curtain · HawsFun</title>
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
        <ConsoleRoom onTextOnly={() => setTextOnly(true)} onFail={onFail} />
      )}
    </>
  )
}

const NARROW = '(max-width: 760px)'

function ConsoleRoom({
  onTextOnly,
  onFail,
}: {
  onTextOnly: () => void
  onFail: () => void
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const handleRef = useRef<TardisHandle | null>(null)
  const [ready, setReady] = useState(false)
  const [entered, setEntered] = useState(false)
  const [selected, setSelected] = useState<ZoneId | null>(null)
  const [hovered, setHovered] = useState<SceneTarget | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const navigate = useNavigate()

  // Sound is on unless the visitor turned it off on an earlier visit. It can
  // only start after a click, so the hum begins with "Step inside".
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

  const select = useCallback((zone: ZoneId) => {
    setEntered(true)
    setSelected(zone)
    handleRef.current?.focus(zone)
    soundRef.current?.start()
    soundRef.current?.play(zone === 'doors' ? 'doors' : 'select')
  }, [])

  const close = useCallback(() => {
    setSelected(null)
    handleRef.current?.focus('overview')
    soundRef.current?.play('close')
  }, [])

  const enter = () => {
    setEntered(true)
    handleRef.current?.focus('overview')
    soundRef.current?.start()
  }

  // Pulling the lever: once per take-off.
  const flyingUntil = useRef(0)
  const takeOff = useCallback(() => {
    const now = performance.now()
    if (now < flyingUntil.current) return
    flyingUntil.current = now + TAKE_OFF_SECONDS * 1000
    setEntered(true)
    handleRef.current?.takeOff()
    soundRef.current?.start()
    soundRef.current?.play('takeOff')
    setToast(
      'Dematerialising… and we have landed! It looks a lot like the same room.',
    )
  }, [])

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
          onSelect: (target) => {
            if (target === 'lever') takeOff()
            else if (isZone(target)) select(target)
            else {
              const prop = PROPS[target]
              soundRef.current?.start()
              soundRef.current?.play(target)
              // Let the arcade's jingle play before leaving the room.
              if (prop.link) {
                const link = prop.link
                setTimeout(() => navigate(link), 450)
              } else setToast(prop.caption)
            }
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
  }, [onFail, select, takeOff, navigate])

  // Shift the 3D view so the zone stays visible beside (or above) the panel.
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

  const index = selected ? ZONES.findIndex((z) => z.id === selected) : -1
  const zone = selected ? zoneById(selected) : null
  const step = (by: number) =>
    select(ZONES[(index + by + ZONES.length) % ZONES.length].id)

  const hoverLabel =
    hovered === 'lever'
      ? 'The Take-off Lever: give it a pull'
      : hovered && isZone(hovered)
        ? `${zoneById(hovered).place}: ${zoneById(hovered).title}`
        : hovered
          ? PROPS[hovered].label
          : null

  return (
    <div ref={stageRef} className={styles.stage} onPointerMove={moveTip}>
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

      {!entered && (
        <section className={styles.intro} aria-labelledby="intro-title">
          <div className={styles.introHead}>
            <img src={timeLordLogo} alt="" className={styles.introLogo} />
            <div>
              <p className={styles.kicker}>Behind the Curtain</p>
              <h1 id="intro-title" className={styles.introName}>
                Steven Haws
              </h1>
            </div>
          </div>
          <img src={profile} alt="Steven" className={styles.introPortrait} />
          <p>
            Come aboard. Each corner of this console room holds a piece of my
            story: my career, education, toolkit, hobbies and family.
          </p>
          <p className={styles.hint}>
            Drag to look around, scroll to zoom, and click anything with a
            glowing circle over it. Other things around the room are worth a
            click, too, and the big red lever on the console takes us off.
          </p>
          <button
            type="button"
            className={styles.primary}
            onClick={enter}
            disabled={!ready}
          >
            Step inside
          </button>
        </section>
      )}

      {entered && (
        <nav className={styles.dock} aria-label="Console room">
          {ZONES.map((z) => (
            <button
              key={z.id}
              type="button"
              aria-pressed={selected === z.id}
              onClick={() => (selected === z.id ? close() : select(z.id))}
            >
              <span className={styles.dockTitle}>{z.title}</span>
              <span className={styles.dockPlace}>{z.place}</span>
            </button>
          ))}
          <button type="button" onClick={takeOff} className={styles.dockRotor}>
            <span className={styles.dockTitle}>Take off</span>
            <span className={styles.dockPlace}>The Lever</span>
          </button>
        </nav>
      )}

      {zone && (
        <aside
          ref={panelRef}
          className={styles.panel}
          aria-labelledby="zone-title"
          key={zone.id}
        >
          <header className={styles.panelHead}>
            <p className={styles.kicker}>{zone.place}</p>
            <h2 id="zone-title" ref={headingRef} tabIndex={-1}>
              {zone.title}
            </h2>
            <button
              type="button"
              className={styles.close}
              onClick={close}
              aria-label="Back to the console room"
            >
              ×
            </button>
          </header>
          <div className={styles.panelBody}>{zone.body}</div>
          <footer className={styles.panelFoot}>
            <button type="button" onClick={() => step(-1)}>
              ← {ZONES[(index - 1 + ZONES.length) % ZONES.length].title}
            </button>
            <button type="button" onClick={() => step(1)}>
              {ZONES[(index + 1) % ZONES.length].title} →
            </button>
          </footer>
        </aside>
      )}

      <p
        className={`${styles.toast} ${zone ? styles.besidePanel : ''}`}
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
          <p className={styles.kicker}>Behind the Curtain</p>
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
