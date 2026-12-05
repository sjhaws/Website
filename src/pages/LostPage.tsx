import { Link } from 'react-router'
import buttonStyles from '../components/RetroButton.module.css'
import styles from './LostPage.module.css'

// Where every wrong turn ends up: a page that doesn't exist, or one that
// crashed. A fairy guide (Navi, drawn here in SVG, no game art) hovers
// about and points the way back to the TARDIS.
export function LostPage({
  detail,
  reload = false,
}: {
  // What went wrong, when a page crashed.
  detail?: string
  // Use a full page load instead of a router link, for when the app crashed.
  reload?: boolean
}) {
  const button = `${buttonStyles.button} ${styles.button}`
  return (
    <div className={styles.page}>
      <title>Lost · HawsFun</title>
      <h1 className={styles.visuallyHidden}>
        {detail ? 'Something went wrong' : 'Page not found'}
      </h1>

      <div className={styles.glade} aria-hidden="true">
        {SPARKLES.map(([left, top, delay], i) => (
          <span
            key={i}
            className={styles.sparkle}
            style={{
              left: `${left}%`,
              top: `${top}%`,
              animationDelay: `${delay}s`,
            }}
          />
        ))}
        <div className={styles.flyX}>
          <div className={styles.flyY}>
            <Fairy />
          </div>
        </div>
      </div>

      <p className={styles.bubble}>
        It looks like you got lost, let me help you get back on track
      </p>

      {reload ? (
        <a href="/" className={button}>
          Back to the TARDIS
        </a>
      ) : (
        <Link to="/" className={button}>
          Back to the TARDIS
        </Link>
      )}

      {detail && <p className={styles.detail}>{detail}</p>}
    </div>
  )
}

// Twinkles in the glade: left %, top %, delay in seconds.
const SPARKLES: [number, number, number][] = [
  [8, 20, 0],
  [22, 70, 1.3],
  [37, 12, 0.6],
  [51, 82, 2.1],
  [64, 28, 1.7],
  [78, 64, 0.3],
  [90, 16, 2.6],
  [94, 78, 1],
]

// A glowing ball of light with four flickering wings.
function Fairy() {
  return (
    <svg className={styles.fairy} viewBox="-60 -60 120 120">
      <defs>
        <radialGradient id="navi-glow">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.18" stopColor="#e6fbff" />
          <stop offset="0.32" stopColor="#7fdcff" stopOpacity="0.9" />
          <stop offset="0.6" stopColor="#2aa8ff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#2aa8ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="navi-wing" x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#bdefff" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <circle className={styles.halo} r="58" fill="url(#navi-glow)" />
      <g className={styles.wings}>
        <Wing x={21} y={-13} rx={22} ry={8} angle={-32} />
        <Wing x={-21} y={-13} rx={22} ry={8} angle={32} />
        <Wing x={16} y={10} rx={15} ry={6} angle={28} />
        <Wing x={-16} y={10} rx={15} ry={6} angle={-28} />
      </g>
      <circle r="10" fill="#fff" />
    </svg>
  )
}

function Wing({
  x,
  y,
  rx,
  ry,
  angle,
}: {
  x: number
  y: number
  rx: number
  ry: number
  angle: number
}) {
  return (
    <ellipse
      cx={x}
      cy={y}
      rx={rx}
      ry={ry}
      transform={`rotate(${angle} ${x} ${y})`}
      fill="url(#navi-wing)"
      stroke="#fff"
      strokeOpacity="0.7"
      strokeWidth="1"
    />
  )
}
