import type { StationId } from './puzzle.ts'

// What each station is called, in the order a keyboard visits them.
export const STATIONS: Record<StationId, { place: string; title: string }> = {
  captain: { place: "Captain's Chair", title: 'Transporter Control' },
  ops: { place: 'Operations', title: 'Diagnostics' },
  engineering: { place: 'Engineering', title: 'Power Distribution' },
  sensors: { place: 'Situation Table', title: 'Sensors' },
  helm: { place: 'Helm', title: 'Navigation' },
  plaque: { place: 'Dedication Plaque', title: 'U.S.S. Defiant' },
  tactical: { place: 'Tactical', title: 'Shields' },
}
export const STATION_ORDER = Object.keys(STATIONS) as StationId[]
