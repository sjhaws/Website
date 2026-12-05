import {
  BREAKERS,
  REGISTRY,
  canEnergize,
  hasLock,
  hasPower,
  pad3,
  type Action,
  type Coordinates,
  type Puzzle,
  type StationId,
} from './puzzle.ts'
import styles from './Defiant.module.css'

type PanelProps = {
  puzzle: Puzzle
  act: (action: Action) => void
}

const NoPower = () => (
  <p className={styles.warning}>
    No power. This station stays dark until main power is restored at
    Engineering.
  </p>
)

export function StationPanel({
  station,
  ...props
}: PanelProps & { station: StationId }) {
  switch (station) {
    case 'ops':
      return <Ops {...props} />
    case 'engineering':
      return <Engineering {...props} />
    case 'sensors':
      return <Sensors {...props} />
    case 'helm':
      return <Helm {...props} />
    case 'plaque':
      return <Plaque />
    case 'tactical':
      return <Tactical {...props} />
    case 'captain':
      return <Captain {...props} />
  }
}

function Ops({ puzzle, act }: PanelProps) {
  const [a, b] = puzzle.fused
  return (
    <>
      <p>
        Operations is running on emergency batteries.{' '}
        {hasPower(puzzle) ? 'Main power is online.' : 'Main power is offline.'}
      </p>
      {puzzle.diagnosed ? (
        <div className={styles.readout} role="status">
          <p className={styles.readoutTitle}>Diagnostic complete</p>
          <p>
            EPS conduits <strong>{a + 1}</strong> and <strong>{b + 1}</strong>{' '}
            are fused. Closing their breakers will overload the grid.
          </p>
          <p>Route power through the other conduits at Engineering.</p>
        </div>
      ) : (
        <button
          type="button"
          className={styles.lcarsButton}
          onClick={() => act({ type: 'diagnose' })}
        >
          Run diagnostic
        </button>
      )}
    </>
  )
}

function Engineering({ puzzle, act }: PanelProps) {
  const power = hasPower(puzzle)
  return (
    <>
      <p>
        Close the breakers to route power from the warp core through the EPS
        conduits.
        {!puzzle.diagnosed && ' Ops can tell you which conduits are safe.'}
      </p>
      <div className={styles.breakers}>
        {Array.from({ length: BREAKERS }, (_, i) => (
          <button
            key={i}
            type="button"
            role="switch"
            aria-checked={puzzle.breakers[i]}
            className={styles.breaker}
            onClick={() => act({ type: 'toggle', index: i })}
          >
            <span className={styles.breakerLever} aria-hidden="true" />
            EPS {i + 1}
          </button>
        ))}
      </div>
      <p
        className={power ? styles.good : styles.warning}
        role="status"
        aria-live="polite"
      >
        {power
          ? 'Main power online. All stations are coming back up.'
          : puzzle.trips > 0 && puzzle.breakers.every((on) => !on)
            ? 'Overload! A fused conduit tripped every breaker.'
            : 'Main power offline.'}
      </p>
    </>
  )
}

function Sensors({ puzzle, act }: PanelProps) {
  if (!hasPower(puzzle)) return <NoPower />
  const { bearing, mark, range } = puzzle.target
  return puzzle.scanned ? (
    <div className={styles.readout} role="status">
      <p className={styles.readoutTitle}>Temporal signature found</p>
      <p>
        A small blue box, much bigger on the inside, adrift at bearing{' '}
        <strong>{pad3(bearing)}</strong> mark <strong>{pad3(mark)}</strong>,
        range <strong>{range}</strong>.
      </p>
      <p>Set those at the Helm to lock the transporter on.</p>
    </div>
  ) : (
    <>
      <p>Long-range sensors are ready.</p>
      <button
        type="button"
        className={styles.lcarsButton}
        onClick={() => act({ type: 'scan' })}
      >
        Scan for the TARDIS
      </button>
    </>
  )
}

const FIELDS: { field: keyof Coordinates; label: string }[] = [
  { field: 'bearing', label: 'Bearing' },
  { field: 'mark', label: 'Mark' },
  { field: 'range', label: 'Range' },
]

function Helm({ puzzle, act }: PanelProps) {
  if (!hasPower(puzzle)) return <NoPower />
  const lock = hasLock(puzzle)
  return (
    <>
      <p>Dial in the TARDIS's position so the transporter can lock on.</p>
      <div className={styles.dials}>
        {FIELDS.map(({ field, label }) => {
          const value = puzzle.course[field]
          const shown = field === 'range' ? String(value) : pad3(value)
          return (
            <div key={field} className={styles.dial}>
              <span className={styles.dialLabel}>{label}</span>
              <button
                type="button"
                className={styles.step}
                aria-label={`Increase ${label.toLowerCase()}`}
                onClick={() => act({ type: 'adjust', field, delta: 1 })}
              >
                ▲
              </button>
              <output className={styles.dialValue} aria-label={label}>
                {shown}
              </output>
              <button
                type="button"
                className={styles.step}
                aria-label={`Decrease ${label.toLowerCase()}`}
                onClick={() => act({ type: 'adjust', field, delta: -1 })}
              >
                ▼
              </button>
            </div>
          )
        })}
      </div>
      <p
        className={lock ? styles.good : styles.warning}
        role="status"
        aria-live="polite"
      >
        {lock
          ? 'Transporter lock established on the TARDIS.'
          : puzzle.scanned
            ? 'No transporter lock.'
            : 'No transporter lock. The situation table can find the TARDIS.'}
      </p>
    </>
  )
}

function Plaque() {
  return (
    <div className={styles.plaque}>
      <p className={styles.plaqueName}>U.S.S. Defiant</p>
      <p className={styles.plaqueRegistry}>NX-74205</p>
      <p>Defiant Class</p>
      <p>Starfleet Advanced Starship Design Bureau</p>
    </div>
  )
}

function Tactical({ puzzle, act }: PanelProps) {
  if (!hasPower(puzzle)) return <NoPower />
  if (puzzle.shieldsDown) {
    return (
      <p className={styles.good} role="status">
        Shields are down. Nothing stands between the transporter and the TARDIS.
      </p>
    )
  }
  const digits = '1234567890'.split('')
  return (
    <>
      <p>
        Shields are up, and nothing can beam through them. Lowering them takes a
        command code.
      </p>
      <output className={styles.codeDisplay} aria-label="Code entered">
        {puzzle.code.padEnd(REGISTRY.length, '·')}
      </output>
      <div className={styles.keypad}>
        {digits.map((d) => (
          <button
            key={d}
            type="button"
            className={styles.key}
            onClick={() => act({ type: 'key', digit: d })}
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          className={`${styles.key} ${styles.keyWide}`}
          onClick={() => act({ type: 'clear' })}
        >
          Clear
        </button>
        <button
          type="button"
          className={`${styles.key} ${styles.keyWide} ${styles.keyEnter}`}
          onClick={() => act({ type: 'enter' })}
        >
          Enter
        </button>
      </div>
      {puzzle.codeWrong && (
        <p className={styles.warning} role="alert">
          Authorization rejected. Every ship's registry is on its dedication
          plaque.
        </p>
      )}
    </>
  )
}

function Captain({ puzzle, act }: PanelProps) {
  const power = hasPower(puzzle)
  const lock = hasLock(puzzle)
  const ready = canEnergize(puzzle)
  const checks: [string, boolean, string][] = [
    ['Main power', power, 'Engineering'],
    ['Transporter lock', lock, 'Helm'],
    ['Shields down', puzzle.shieldsDown, 'Tactical'],
  ]
  return (
    <>
      <p>
        The transporter controls on the armrest. Get everything ready, then beam
        back to the TARDIS.
      </p>
      <ul className={styles.checklist}>
        {checks.map(([label, done, where]) => (
          <li key={label} className={done ? styles.done : ''}>
            <span aria-hidden="true">{done ? '◉' : '○'}</span> {label}
            <span className={styles.where}>
              {done ? 'Ready' : `Not yet: see ${where}`}
            </span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={`${styles.lcarsButton} ${styles.energize}`}
        disabled={!ready}
        onClick={() => act({ type: 'energize' })}
      >
        Energize
      </button>
    </>
  )
}
