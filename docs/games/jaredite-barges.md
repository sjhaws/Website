# Jaredite Barges

- **Design:** the "Jaredite Barges: Game Design Document" (Claude Doc, https://claude.ai/code/artifact/72da4058-80de-403b-af87-2d5644a17cc8)
- **Route:** `/games/jaredite-barges`
- **Status:** built in `src/games/jaredite-barges/` (2026-10-06), new to the site rather than ported. The design's open questions were settled with defaults while building (see **Decided**); each is a constant that's easy to change after playtesting.
- **Type:** Phaser 3 game (3.90 from npm, Arcade Physics), run through `start(container)` / `stop()` like I, Nephi

A three-level, bird's-eye game: steer one Jaredite barge across the ocean to the promised land (Ether 6), dodging hazards that grow each level and gathering the glowing stones the Lord touched.

## Module contract

`start(container)` waits for the site's pixel font, then creates a `Phaser.Game` with `container` as its parent. The game is 1920×1080 and scales to fit the container. A `ResizeObserver` refits it whenever the container changes size, as in I, Nephi.

While a level runs it also adds a joystick ring and knob to the container, and `pointerdown`/`move`/`up`/`cancel` listeners to it. Each level removes them when it ends, and so does destroying the game.

`stop()` disconnects the observer and calls `game.destroy(true)`. Phaser removes its canvas and listeners and closes its audio, and the music's timer is cleared when the game is destroyed. Phaser's one `document` `visibilitychange` listener stays behind, as with I, Nephi.

## Files

| File | What it holds |
|---|---|
| `game.ts` | `start`, the Phaser setup |
| `screens.ts` | Loading, the title screen, and the opening and closing story screens (text fitted to the panel as in I, Nephi) |
| `play.ts` | A level: steering, hazards, stones, the HUD, finishing and sinking |
| `levels.ts` | The three levels and their layouts (pure, tested) |
| `rules.ts` | Health, damage and healing (pure, tested) |
| `hits.ts` | What counts as touching (pure, tested) |
| `steering.ts` | The touch joystick (pure, tested) |
| `music.ts` | The tune, chords and chimes as note names (pure, tested) |
| `sound.ts` | Plays the music and chimes with Web Audio; the sound on/off setting |
| `ui.ts` | The site's colors, font, buttons and panels inside the game |
| `art.ts` | Every picture, its file and the size it's drawn at |
| `assets/*.svg` | The art: one file per item |

## How it plays

- **Screens:** title (**Start**) → opening story (**Set Sail**) → levels 1 to 3 straight through → closing story (**Play Again** goes back to the title). Enter or Space presses each screen's button. The opening says how to steer on the device in use (touch or keys).
- **The view** scrolls right at the level's speed. The barge can be steered anywhere in the view; the scroll carries it along, and it can't fall off the left edge.
- **Controls:**
  - Keys: arrows or WASD, in any direction, diagonals too.
  - Touch: a joystick appears wherever a finger lands, anywhere in the game's box (on a phone held upright, the space below the game too). Sliding away from that point steers that way, harder the farther it goes, up to 48 px. Past that, the joystick follows the finger, so turning around is quick.
  - Sound on/off: the speaker in the bottom right corner, or **M**. The choice is saved in the browser (`hawsfun.jaredite-barges.muted`).
- **Health bar** (top left): full at 100. Green above half, yellow above a quarter, red below. A hit shakes the view, shoves the barge away, shows the damage in red, and makes the barge blink for 1.5 s, while nothing can hurt it. When the bar is empty, "Battered by the waves!" shows over the dimmed sea and the level restarts with full health.
- **Glowing stones:** 4 a level, near the clear path. Each restores 25 health, with sparkles and chimes, while the music fades out and back in. The count is in the top right.
- **Progress:** the line under the level's name shows how far there is to go.
- **Each level starts** with a banner (its number, title and what's new), on a stretch of open sea.

| Level | Title | Hazards | Scroll speed | Length | About |
|---|---|---|---|---|---|
| 1 | Setting Out | Rocks, rapids | 230 px/s | 15,000 px | 1 minute |
| 2 | The Furious Wind | + wind | 248 px/s | 19,500 px | 1¼ minutes |
| 3 | Monsters of the Sea | + 2 turtles, 2 stingrays, 1 whale | 265 px/s | 24,500 px | 1½ minutes |

- **Layouts** are made from a fixed seed, so they're the same every time (`layoutLevel` in `levels.ts`). Each winds a hidden clear path across the sea that no rock or rapids touches; tests check the barge can always follow it.
- **Rocks** (3 kinds) cost 25.
- **Rapids** carry the barge along their current (up, down or back, taking turns) at 300 px/s, and cost 10 on entering. While the barge stays in them they cost 10 more every 1.5 s. Arrows and foam drift with the current.
- **Wind** (levels 2 and 3) only pushes. Streaks start blowing across the screen and "Gust of wind!" shows; 0.7 s later the push starts. A gust pushes at 260 px/s, slower than the barge steers (520 px/s), for 2.2 to 3.2 s.
- **Sea creatures** (level 3) each have open water to themselves. Turtles paddle in slow circles (15). Stingrays glide in figures of eight (20). The whale swims to and fro, mostly deep down, dark and harmless. Bubbles rise for 1.3 s before it surfaces, and then it spouts for 2.8 s, when it costs 30.
- **Finish:** levels 1 and 2 end in calm water. Sailing into it shows "Calm water!" and the next level's name, then that level starts. Level 3 ends at the shore of the promised land with "Land ho!", then the closing story.
- **Music:** a 16-bar tune in D minor in 6/8, generated in code. A square-wave lead plays over soft chords, a bass and swells of wave noise. It plays through every level and stops on the closing and title screens.

## Look

- Every screen uses the site's own CSS custom properties (`src/styles/tokens.css`), read when the game starts. That gives the yellow text with a green shadow, the Press Start 2P font, and blue buttons with a yellow border and green glow that turn red with white text under the pointer. Panels are black with a yellow border and green drop shadow, like the health bar.
- The art is flat vector drawings viewed from above, made for the site. The story screens' backgrounds are side views: the title is the eight barges at night; the opening is dawn by Mount Shelem, with tents on the shore; the closing is the people bowing on the shore of the promised land.
- **Swapping art:** replace a file in `assets/`, or point its entry in `art.ts` at a new one. A PNG or WebP works like an SVG, at any resolution, since everything is drawn at the size listed in `art.ts`.
- **Swapping music:** see the note at the top of `sound.ts`. The tune itself is note names in `music.ts`.

## Decided

The design left these open. Defaults were chosen while building; change them after playtesting.

| Question | Default | Where |
|---|---|---|
| Damage per hazard, and a stone's healing | Rock 25, rapids 10, turtle 15, stingray 20, whale 30; a stone heals 25 | `DAMAGE`, `STONE_HEAL` in `rules.ts` |
| Invincibility after a hit, as in Nephi Journey? | Yes, 1.5 s of blinking | `HURT_MS` in `rules.ts` |
| What rapids and wind do | Rapids push and hurt; wind only pushes | `CURRENT_SPEED`, `WIND_SPEED` in `play.ts` |
| How long each level takes | About 1, 1¼ and 1½ minutes | `speed`, `length` in `LEVELS` |
| Do sea creatures move? | Yes: turtles circle, stingrays glide in figures of eight, the whale surfaces now and then | `TURTLE`, `STINGRAY`, `WHALE` in `play.ts` |

Not in the design, also chosen: health refills at the start of each level; the view scrolls right (a wide view on a 16:9 screen shows more sea ahead than scrolling up would); a sound on/off switch.

## Regression checklist

- [ ] Jaredite Barges is on the Games menu, after I, Nephi, and opens at `/games/jaredite-barges`
- [ ] The title, opening and closing screens match the site: pixel font, yellow text with green shadows, blue buttons that turn red under the pointer
- [ ] **Start**, **Set Sail** and **Play Again** each work with one click or tap, and with Enter or Space
- [ ] Arrows and WASD steer in all directions; the page doesn't scroll while playing
- [ ] On a phone: a finger anywhere in the box shows the joystick and steers; the page doesn't scroll or zoom; the hint "Slide anywhere to steer" shows when held upright
- [ ] **Full screen** fills the screen (sideways on Android), and ✕ or Escape leaves it
- [ ] A rock, rapids or creature lowers the health bar, shoves the barge and makes it blink; nothing hurts it while it blinks
- [ ] Rapids carry the barge the way their arrows point
- [ ] Gusts (levels 2 and 3) show streaks and "Gust of wind!" first, then push the barge, and can be steered against
- [ ] Turtles circle, stingrays glide, and the whale is dark and harmless when deep, bubbles, then surfaces and spouts (and only then hurts)
- [ ] A glowing stone raises the health bar, counts in the top right, sparkles, and the music fades for the chimes and comes back
- [ ] An empty health bar shows "Battered by the waves!" and restarts the level with full health
- [ ] Calm water ends levels 1 and 2 and starts the next level; the shore ends level 3 and shows the closing story
- [ ] The speaker and **M** turn the sound off and on, and it stays that way after reloading
- [ ] After leaving the game the canvas and joystick are gone, the music stops, and keys do nothing; reopening it doesn't make it run faster

## Achievement hooks

- Reach the promised land.
- Finish a level without a scratch, or the whole voyage.
- Gather all 12 glowing stones.
