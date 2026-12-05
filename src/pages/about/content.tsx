import type { ReactNode } from 'react'
import cheese from './assets/cheese.png'
import couplePhoto from './assets/profile.jpg'
import racquetball from './assets/RaCquetball.jpg'
import recumbent from './assets/recumbent.png'
import uofuLogo from './assets/UofUlogo.png'
import usuLogo from './assets/USUlogo.png'
import styles from './About.module.css'

// Each zone is one area of the console room. Its id must match a zone the 3D
// scene builds (see tardis/scene.ts). The order here is the tour order.
export type ZoneId =
  | 'console'
  | 'library'
  | 'chalkboard'
  | 'hobbies'
  | 'family'
  | 'garage'
  | 'doors'

export type Zone = {
  id: ZoneId
  /** The place in the room, shown on the nav and the hover label. */
  place: string
  /** What the place is about. */
  title: string
  body: ReactNode
}

export const ZONES: readonly Zone[] = [
  {
    id: 'console',
    place: 'The Console',
    title: 'Career',
    body: (
      <>
        <p>
          For the first 4 years of my career, I worked in HR starting as an
          Assistant and working my way up to Generalist and Consultant. I then
          joined the IT department to help build a new HRIS system in house, got
          trained as a developer and system administrator, and worked on the
          project for 3 years.
        </p>
        <p>
          After that project ended, I worked as the IT Manager for a growing
          manufacturing company, at which point the company was purchased by a
          PE group and I moved to my next position as a Senior IT Manager for a
          Financial Services company.
        </p>
        <p>
          After 4 years, they were purchased by a larger company and I was moved
          to a new position as the IT Project Manager working with NetSuite,
          Workday, and our Active Directory (hybrid).
        </p>
        <p>
          Today, I'm an IT Director and Consultant with an enthusiasm for AI.
        </p>
      </>
    ),
  },
  {
    id: 'library',
    place: 'The Library',
    title: 'Education',
    body: (
      <>
        <div className={styles.logos}>
          <img
            src={usuLogo}
            alt="Utah State University Logo"
            className={styles.usu}
          />
          <img
            src={uofuLogo}
            alt="University of Utah Logo"
            className={styles.uofu}
          />
        </div>
        <p>
          I graduated from Utah State University with a Business Management
          Degree focusing on Human Resources.
        </p>
        <p>
          While working as a Senior IT Manager, I got my MSIS degree from the
          University of Utah to keep learning and growing my skills.
        </p>
      </>
    ),
  },
  {
    id: 'chalkboard',
    place: 'The Chalkboard',
    title: 'Toolkit',
    // Drawn from the career and hobby text; the chalkboard texture in
    // tardis/textures.ts writes the same list, so change both together.
    body: (
      <ul className={styles.toolkit}>
        <li>HR: Assistant, Generalist, Consultant</li>
        <li>In-house HRIS development</li>
        <li>System administration</li>
        <li>IT management</li>
        <li>Project management</li>
        <li>NetSuite</li>
        <li>Workday</li>
        <li>Active Directory (hybrid)</li>
        <li>Linux</li>
        <li>Augmented reality (Aryzon)</li>
      </ul>
    ),
  },
  {
    id: 'hobbies',
    place: 'The Armchair Corner',
    title: 'Hobbies',
    body: (
      <>
        <div className={styles.hobbyImages}>
          <img
            src={recumbent}
            alt="Recumbent tricycle logo"
            className={styles.recumbent}
          />
          <img src={cheese} alt="cheese wedge" className={styles.cheese} />
        </div>
        <p>
          My friends and family know me best for my eclectic hobbies, and above
          are two of the most unique. I enjoy riding my recumbent trike and
          making artisanal cheeses.
        </p>
        <p>
          Some of my other hobbies include tinkering with my Linux box, working
          on an augmented reality app for a company called Aryzon, playing retro
          video games, water fights, and racquetball.
        </p>
        <img
          src={racquetball}
          alt="Utah State University Racquetball Team Logo"
          className={styles.racquetball}
        />
      </>
    ),
  },
  {
    id: 'family',
    place: 'The Sideboard',
    title: 'Family',
    body: (
      <>
        <img
          src={couplePhoto}
          alt="Steven and his wife"
          className={styles.familyPhoto}
        />
        <p>
          A few years after graduating from Utah State University, I ran into
          one of my friends from college. Unknown to her, I had wanted to date
          her in college but didn't have the courage to ask her out. After a few
          months of catching up, we started dating and were quickly married.
        </p>
        <p>
          We now have four more members of our family, all of whom get their
          stubbornness from their father and kindness from their mother.
        </p>
      </>
    ),
  },
  {
    id: 'garage',
    place: 'The Garage',
    title: 'Getting Around',
    body: (
      <>
        <p>
          I love efficient transportation. Getting somewhere on as little energy
          as possible is a puzzle I never get tired of, and it's a big part of
          why I ride a recumbent trike.
        </p>
        <p>
          Parked here is an Aptera: a three-wheeled solar electric vehicle,
          shaped to slip through the air, that tops itself up from the sun
          whether it is parked or on the road.
        </p>
        <p>
          If you'd like one too, you can reserve yours with my referral link:{' '}
          <a
            href="https://aptera.us/reserve/?referral_code=hZWM9mkh"
            target="_blank"
            rel="noreferrer"
          >
            Reserve an Aptera
          </a>
        </p>
      </>
    ),
  },
  {
    id: 'doors',
    place: 'The Doors',
    title: 'Contact',
    body: (
      <>
        <p>
          I am always happy to connect with others, whether it be for work,
          networking, or just to chat about shared interests.
        </p>
        <p>
          Feel free to connect with me on LinkedIn:{' '}
          <a
            href="https://www.linkedin.com/in/steven-haws/"
            target="_blank"
            rel="noreferrer"
          >
            My LinkedIn
          </a>
        </p>
      </>
    ),
  },
]

export function zoneById(id: ZoneId): Zone {
  const zone = ZONES.find((z) => z.id === id)
  if (!zone) throw new Error(`Unknown zone ${id}`)
  return zone
}

// Props: smaller things around the room to discover. They have no beacon;
// hovering names them, and clicking zooms in and shows the caption.
export type PropId =
  'arcade' | 'workbench' | 'balloons' | 'cheeseCave' | 'piano' | 'coatStand'

export type Prop = {
  place: string
  title: string
  caption: string
  /** An in-site path the prop's Start button opens. */
  link?: string
}

export const PROPS: Record<PropId, Prop> = {
  arcade: {
    place: 'The Arcade',
    title: 'Retro Games',
    caption:
      'Retro games are a favourite, so I build my own. Press Start to play them.',
    link: '/games',
  },
  workbench: {
    place: 'The Workbench',
    title: 'Tinkering',
    caption:
      'My Linux box, a 3D printer and an Aryzon AR headset: there is always something to tinker with.',
  },
  balloons: {
    place: 'The Balloon Bucket',
    title: 'Water Fights',
    caption: 'Always ready for a water fight.',
  },
  cheeseCave: {
    place: 'The Cheese Cave',
    title: 'Cheese Making',
    caption: 'Wheels of homemade cheese, quietly ageing.',
  },
  piano: {
    place: 'The Piano',
    title: 'Music',
    caption: 'I play the piano, and I arrange hymns for the organ.',
  },
  coatStand: {
    place: 'The Coat Stand',
    title: 'Dressing Up',
    caption: "It's always better to overdress.",
  },
}

/** Anything in the room that can be zoomed into. */
export type SpotId = ZoneId | PropId

export function isZone(id: string): id is ZoneId {
  return ZONES.some((zone) => zone.id === id)
}

export function spotInfo(id: SpotId): { place: string; title: string } {
  return isZone(id) ? zoneById(id) : PROPS[id]
}
