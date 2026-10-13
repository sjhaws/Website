import styles from './Privacy.module.css'

// The privacy policy for the I, Nephi Android game: the web copy that Play
// Console links to. The game shows the same policy in About & Credits (its
// PRIVACY_* strings); keep the two in step, and see the game's
// docs/05-content-rights-compliance.md §3.
// Change the effective date whenever the policy changes.
const EFFECTIVE = 'October 12, 2026'
const CONTACT = 'drhmstudios@proton.me'

export function Component() {
  return (
    <article className={styles.page}>
      <title>I, Nephi Privacy Policy · HawsFun</title>
      <h1 className={styles.title}>I, Nephi Privacy Policy</h1>
      <p className={styles.meta}>
        Effective {EFFECTIVE} · The I, Nephi game for Android, by DRHM Studios
      </p>

      <div className={styles.body}>
        <p className={styles.lead}>
          I, Nephi does not collect, share or sell any personal information.
        </p>

        <h2>What the game keeps</h2>
        <ul>
          <li>
            The game plays fully offline. It does not ask for internet access
            and never connects to the internet.
          </li>
          <li>
            There are no accounts, ads, analytics, tracking or third-party
            services of any kind.
          </li>
          <li>
            Each player profile has a nickname and a color. They are saved only
            on your device, with that player's progress and settings, and are
            never sent anywhere. Removing a player deletes their progress;
            uninstalling the game removes everything it saved.
          </li>
        </ul>

        <h2>Your device and Google Play</h2>
        <ul>
          <li>
            <strong>Backup.</strong> If backup is turned on in your device
            settings, Android may back up the game's progress to your Google
            account. The developer has no access to these backups.
          </li>
          <li>
            <strong>Read to me.</strong> Reading verses aloud uses your device's
            own text-to-speech, which works under its own privacy policy. The
            game only gives it the words on the screen.
          </li>
          <li>
            <strong>Crash reports.</strong> If you share usage and diagnostics
            with Google, Google Play may give the developer anonymous crash and
            performance reports, such as the phone model, Android version and
            what went wrong. Nothing in them identifies you.
          </li>
          <li>
            <strong>Gospel Library.</strong> The Gospel Library links (in About
            &amp; Credits and the chapter reader) open the Gospel Library app or
            website, which has its own privacy policy.
          </li>
        </ul>

        <h2>Children</h2>
        <p>
          I, Nephi is rated for players 13 and over and is made to be
          family-friendly. It collects no personal information from anyone, of
          any age.
        </p>

        <h2>Changes</h2>
        <p>
          If this policy changes, the new version will be posted on this page
          with a new effective date.
        </p>

        <h2>Contact</h2>
        <p>
          Questions about this policy:{' '}
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
        </p>
      </div>
    </article>
  )
}
