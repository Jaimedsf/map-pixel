import { decodePolyline6, distance, type LngLat } from './geo'

export type Kind = 'start' | 'straight' | 'slight-right' | 'right' | 'sharp-right' | 'uturn' | 'sharp-left' | 'left' |
  'slight-left' | 'merge' | 'roundabout' | 'roundabout-exit' | 'ferry' | 'arrive'

export interface Maneuver {
  kind: Kind
  street: string
  /** Metros desde o começo da rota até a manobra. */
  start: number
  /** Ponto da rota em que ela acontece. */
  index: number
  /** Segundos gastos do começo desta manobra até a próxima. */
  duration: number
  exit?: number
}

export interface Route {
  coords: LngLat[]
  /** Distância acumulada em cada ponto. */
  cum: number[]
  length: number
  duration: number
  maneuvers: Maneuver[]
}

const KINDS: Record<number, Kind> = {
  1: 'start', 2: 'start', 3: 'start', 4: 'arrive', 5: 'arrive', 6: 'arrive', 7: 'straight', 8: 'straight',
  9: 'slight-right', 10: 'right', 11: 'sharp-right', 12: 'uturn', 13: 'uturn', 14: 'sharp-left', 15: 'left',
  16: 'slight-left', 17: 'straight', 18: 'slight-right', 19: 'slight-left', 20: 'slight-right', 21: 'slight-left',
  22: 'straight', 23: 'slight-right', 24: 'slight-left', 25: 'merge', 26: 'roundabout', 27: 'roundabout-exit',
  28: 'ferry', 29: 'straight', 37: 'merge', 38: 'merge',
}

export function parseValhalla(data: any): Route {
  const leg = data?.trip?.legs?.[0]
  if (!leg?.shape || !leg.maneuvers?.length) throw new Error(data?.error ?? 'Resposta sem rota')
  const coords = decodePolyline6(leg.shape)
  const cum = [0]
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + distance(coords[i - 1], coords[i]))
  return {
    coords, cum, length: cum[cum.length - 1], duration: data.trip.summary.time,
    maneuvers: leg.maneuvers.map((m: any): Maneuver => ({
      kind: KINDS[m.type] ?? 'straight',
      street: m.begin_street_names?.[0] ?? m.street_names?.[0] ?? '',
      start: cum[m.begin_shape_index], index: m.begin_shape_index, duration: m.time, exit: m.roundabout_exit_count,
    })),
  }
}
