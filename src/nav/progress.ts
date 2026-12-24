import { bearing, project, turn, type LngLat } from './geo'
import type { Maneuver, Route } from './route'

export interface Fix { at: LngLat; accuracy: number; heading?: number | null; speed?: number | null }

export interface Progress {
  at: LngLat
  bearing: number
  along: number
  segment: number
  next: Maneuver
  toNext: number
  remaining: number
  remainingTime: number
  offRoute: boolean
  arrived: boolean
}

const OFF_METERS = 40, OFF_FIXES = 3, ARRIVE_METERS = 25

/** Posição por antena ou Wi-Fi erra centenas de metros: não serve para guiar. */
export const usable = (fix: Fix) => fix.accuracy <= 100

/** Acompanha a posição ao longo de uma rota. */
export class Tracker {
  private along = 0
  private strikes = 0
  constructor(readonly route: Route) {}

  update(fix: Fix): Progress {
    const limit = Math.max(OFF_METERS, fix.accuracy)
    // Primeiro procura perto de onde estávamos: ruas repetidas não podem puxar a posição.
    let hit = this.search(fix, this.along - 60, this.along + 300, true)
    // Uma leitura isolada fora do lugar não basta para saltar adiante.
    if (hit.off > limit && this.strikes) {
      const ahead = this.search(fix, this.along, Infinity)
      if (ahead.off <= limit) hit = ahead
    }
    if (hit.off > limit) this.strikes++
    else { this.strikes = 0; this.along = hit.along }

    const { route, along } = this
    const next = route.maneuvers.find((m) => m.kind !== 'start' && m.start > along + 1) ?? route.maneuvers[route.maneuvers.length - 1]
    const i = route.maneuvers.indexOf(next)
    const prev = route.maneuvers[Math.max(0, i - 1)]
    const span = next.start - prev.start
    const toNext = Math.max(0, next.start - along)
    const later = route.maneuvers.slice(i).reduce((s, m) => s + m.duration, 0)
    const remaining = Math.max(0, route.length - along)
    return {
      at: hit.at, along, segment: hit.i, next, toNext, remaining,
      bearing: bearing(route.coords[hit.i], route.coords[hit.i + 1]),
      remainingTime: later + (span > 0 ? prev.duration * Math.min(1, toNext / span) : 0),
      offRoute: this.strikes >= OFF_FIXES,
      arrived: remaining < ARRIVE_METERS,
    }
  }

  /**
   * Trecho mais próximo. Com `near`, a rota que passa duas vezes pelo mesmo lugar (retorno, outra pista)
   * não vence só por alguns metros: pesam também a distância já percorrida e o sentido do carro.
   */
  private search(fix: Fix, from: number, to: number, near = false) {
    const { coords, cum } = this.route, p = fix.at
    const moving = near && fix.heading != null && (fix.speed ?? 0) > 3
    let lowest = Infinity
    let best = { off: Infinity, along: 0, i: 0, at: coords[0] }
    for (let i = 0; i < coords.length - 1; i++) {
      if (cum[i + 1] < from || cum[i] > to || cum[i + 1] === cum[i]) continue
      const q = project(p, coords[i], coords[i + 1])
      const along = cum[i] + q.t * (cum[i + 1] - cum[i])
      const against = moving && Math.abs(turn(bearing(coords[i], coords[i + 1]), fix.heading!)) > 100
      const cost = q.off + (near ? Math.abs(along - this.along) * 0.15 : 0) + (against ? 30 : 0)
      if (cost < lowest) { lowest = cost; best = { off: q.off, at: q.at, i, along } }
    }
    return best
  }
}
