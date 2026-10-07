// Jaredite Barges: the music, written out to edit by ear. sound.ts plays it.
//
// A 16-bar tune in D minor with a sea-shanty lilt: 6/8 time, so six eighth
// notes a bar, counted in two beats of three.

/** Eighth notes in a bar. */
export const STEPS_PER_BAR = 6

/** Each chord: soft notes held through the bar, and the bass's root. */
export const CHORDS: Record<string, { pad: string; root: string }> = {
  Dm: { pad: 'D3 F3 A3', root: 'D2' },
  C: { pad: 'C3 E3 G3', root: 'C2' },
  Bb: { pad: 'Bb2 D3 F3', root: 'Bb1' },
  F: { pad: 'F3 A3 C4', root: 'F2' },
  A: { pad: 'C#3 E3 A3', root: 'A1' },
}

/** One chord a bar. */
export const PROGRESSION = 'Dm C Bb C Dm F C Dm Bb F C Dm Bb C A Dm'.split(' ')

/** The tune, a bar to a string: each note and how many eighths it lasts. */
export const MELODY = [
  'D5:2 A4:1 F4:2 A4:1',
  'G4:2 E4:1 G4:2 C5:1',
  'D5:2 Bb4:1 F4:2 Bb4:1',
  'C5:2 A4:1 G4:3',
  'F4:2 A4:1 D5:2 E5:1',
  'F5:2 E5:1 C5:2 A4:1',
  'G4:2 A4:1 Bb4:2 G4:1',
  'A4:1 G4:1 E4:1 D4:3',
  'F5:3 D5:3',
  'C5:3 A4:3',
  'E5:2 D5:1 C5:2 G4:1',
  'A4:6',
  'D5:2 C5:1 Bb4:2 A4:1',
  'G4:2 A4:1 Bb4:2 C5:1',
  'E5:2 C#5:1 A4:3',
  'D5:6',
]

/** The chimes: a rising D major arpeggio, high and bright. */
export const CHIMES = 'D6 F#6 A6 D7 A6 D7'.split(' ')
export const CHIME_GAP = 0.13

const SEMITONES: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
}

/** A note's MIDI number, from a name like 'C#5' or 'Bb4' (A4 is 69). */
export function midi(name: string): number {
  const match = /^([A-G])([#b]?)(\d)$/.exec(name)
  if (!match) throw new Error(`Not a note: ${name}`)
  const [, letter, accidental, octave] = match
  const shift = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0
  return SEMITONES[letter] + shift + (Number(octave) + 1) * 12
}
