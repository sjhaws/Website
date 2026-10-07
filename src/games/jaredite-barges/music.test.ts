import { describe, expect, it } from 'vitest'
import {
  CHIMES,
  CHORDS,
  MELODY,
  midi,
  PROGRESSION,
  STEPS_PER_BAR,
} from './music.ts'

describe('the music', () => {
  it('names notes as MIDI numbers', () => {
    expect(midi('A4')).toBe(69)
    expect(midi('C4')).toBe(60)
    expect(midi('C#5')).toBe(73)
    expect(midi('Bb1')).toBe(34)
    expect(() => midi('H2')).toThrow()
  })

  it('has a chord for every bar of the tune', () => {
    expect(MELODY).toHaveLength(PROGRESSION.length)
    for (const name of PROGRESSION) expect(CHORDS[name]).toBeDefined()
  })

  it('fills every bar exactly', () => {
    for (const bar of MELODY) {
      const eighths = bar
        .split(' ')
        .map((note) => Number(note.split(':')[1]))
        .reduce((sum, length) => sum + length, 0)
      expect(eighths, bar).toBe(STEPS_PER_BAR)
    }
  })

  it('writes only real notes', () => {
    const notes = [
      ...MELODY.flatMap((bar) => bar.split(' ').map((n) => n.split(':')[0])),
      ...Object.values(CHORDS).flatMap(({ pad, root }) => [
        ...pad.split(' '),
        root,
      ]),
      ...CHIMES,
    ]
    for (const note of notes) expect(() => midi(note), note).not.toThrow()
  })
})
