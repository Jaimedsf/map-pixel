import { distance, type LngLat } from '../nav/geo'
import type { Route } from '../nav/route'
import type { Place, SpeedLimit } from './api'

/** Últimas rotas calculadas, para usar quando não houver internet. Ficam só neste aparelho. */
interface Saved { to: LngLat; route: Omit<Route, 'cum' | 'length'>; limits: SpeedLimit[] }
const KEY = 'mp:rotas', KEEP = 5

const read = (): Saved[] => { try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l : [] } catch { return [] } }
function write(list: Saved[]) {
  // Se não couber, guarda menos rotas.
  for (let n = list.length; n >= 0; n--) try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, n))); return } catch { /* cheio */ }
}

const near = (a: LngLat, b: LngLat) => distance(a, b) < 100

export function saveRoute(to: LngLat, r: Route, limits: SpeedLimit[] = []): void {
  const coords = r.coords.map(([x, y]): LngLat => [Number(x.toFixed(6)), Number(y.toFixed(6))])
  write([{ to, limits, route: { coords, duration: r.duration, maneuvers: r.maneuvers } }, ...read().filter((s) => !near(s.to, to))].slice(0, KEEP))
}

/** A parte da rota que falta a partir de onde a pessoa está, ou nada se ela estiver longe do caminho. */
export function savedRoute(to: LngLat, from: LngLat): { route: Route; limits: SpeedLimit[] } | null {
  const s = read().find((x) => near(x.to, to))
  return s ? trim(s, from) : null
}

export function trim(s: Pick<Saved, 'route' | 'limits'>, from: LngLat): { route: Route; limits: SpeedLimit[] } | null {
  const all = s.route.coords
  let first = 0, best = Infinity
  all.forEach((p, i) => { const d = distance(p, from); if (d < best) { best = d; first = i } })
  if (best > 500 || first >= all.length - 1) return null
  const coords = all.slice(first), cum = [0]
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + distance(coords[i - 1], coords[i]))
  let skipped = 0
  for (let i = 1; i <= first; i++) skipped += distance(all[i - 1], all[i])
  const length = cum[cum.length - 1]
  const later = s.route.maneuvers.filter((m) => m.index > first)
  const now = s.route.maneuvers.filter((m) => m.index <= first).pop()!
  const end = later[0]?.index ?? all.length - 1, whole = Math.max(1, end - now.index)
  const maneuvers = [{ ...now, kind: 'start' as const, index: 0, start: 0, duration: (now.duration * (end - first)) / whole },
    ...later.map((m) => ({ ...m, index: m.index - first, start: cum[m.index - first] }))]
  return {
    route: { coords, cum, length, duration: maneuvers.reduce((t, m) => t + m.duration, 0), maneuvers },
    limits: s.limits.map((l) => ({ ...l, from: Math.max(0, l.from - skipped) })),
  }
}

// ---------- viagem interrompida ----------
const TRIP = 'mp:viagem'
export const startTrip = (p: Place) => { try { localStorage.setItem(TRIP, JSON.stringify({ place: p, t: Date.now() })) } catch { /* modo privado */ } }
export const endTrip = () => { try { localStorage.removeItem(TRIP) } catch { /* modo privado */ } }
/** Se o app fechou no meio de uma viagem nas últimas 6 horas, para onde era. */
export function openTrip(): Place | null {
  try { const v = JSON.parse(localStorage.getItem(TRIP) ?? 'null'); return v && Date.now() - v.t < 6 * 3600e3 && Array.isArray(v.place?.at) ? v.place : null } catch { return null }
}
