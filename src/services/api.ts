import type { LngLat } from '../nav/geo'
import { decodePolyline6, distance } from '../nav/geo'
import { parseValhalla, type Route } from '../nav/route'

const PHOTON = 'https://photon.komoot.io'
const VALHALLA = 'https://valhalla1.openstreetmap.de'

export interface Place { name: string; detail: string; at: LngLat; cls?: string }

const RETRY_MS = 600

/** Uma queda de sinal ou erro do servidor ganha uma segunda chance; pedido recusado (4xx), não. */
export async function json(url: string, init: RequestInit = {}, signal?: AbortSignal): Promise<any> {
  for (let last = false; ; last = true) {
    const limit = AbortSignal.timeout(12000)
    try {
      const res = await fetch(url, { ...init, signal: signal ? AbortSignal.any([signal, limit]) : limit })
      if (res.ok) return await res.json()
      if (last || res.status < 500) throw Object.assign(new Error(`HTTP ${res.status}`), { final: true })
    } catch (e) {
      if (last || signal?.aborted || (e as any).final) throw e
    }
    await new Promise((r) => setTimeout(r, RETRY_MS))
  }
}

export function parsePlaces(data: any): Place[] {
  return (data?.features ?? []).map((f: any): Place => {
    const p = f.properties
    const street = [p.street, p.housenumber].filter(Boolean).join(', ')
    const name = p.name || street || p.city || 'Lugar sem nome'
    const detail = [street, p.district, p.city, p.state].filter((v, i, a) => v && v !== name && a.indexOf(v) === i).slice(0, 3).join(' · ')
    return { name, detail, at: f.geometry.coordinates, cls: p.osm_value }
  })
}

export async function search(q: string, near: LngLat, signal?: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({ q, lon: near[0].toFixed(3), lat: near[1].toFixed(3), limit: '8' })
  return parsePlaces(await json(`${PHOTON}/api?${params}`, {}, signal))
}

export async function placeAt(at: LngLat): Promise<Place> {
  const pin: Place = { name: 'Ponto no mapa', detail: `${at[1].toFixed(5)}, ${at[0].toFixed(5)}`, at }
  try {
    const [p] = parsePlaces(await json(`${PHOTON}/reverse?lon=${at[0]}&lat=${at[1]}&limit=1`))
    return p ? { ...p, at } : pin
  } catch { return pin }
}

const post = (path: string, body: unknown) =>
  json(VALHALLA + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export async function getRoute(from: LngLat, to: LngLat, heading?: number | null): Promise<Route> {
  const start: any = { lon: from[0], lat: from[1] }
  // Em movimento, a rota nova deve partir no sentido em que o carro já vai.
  if (heading != null) Object.assign(start, { heading: Math.round(heading), heading_tolerance: 60 })
  return parseValhalla(await post('/route', { locations: [start, { lon: to[0], lat: to[1] }], costing: 'auto', language: 'pt-BR' }))
}

export interface SpeedLimit { from: number; kmh: number | null }

export function parseLimits(data: any, coords: LngLat[]): SpeedLimit[] {
  const cum = [0]
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + distance(coords[i - 1], coords[i]))
  return (data?.edges ?? []).map((e: any) => ({
    from: cum[e.begin_shape_index] ?? 0,
    kmh: typeof e.speed_limit === 'number' && e.speed_limit > 0 ? e.speed_limit : null,
  }))
}

/** Limites ao longo da rota. São um extra: sem eles a navegação segue igual. */
export async function getLimits(route: Route): Promise<SpeedLimit[]> {
  const data = await post('/trace_attributes', {
    shape: route.coords.map(([lon, lat]) => ({ lon, lat })), costing: 'auto', shape_match: 'walk_or_snap',
    filters: { attributes: ['edge.speed_limit', 'edge.begin_shape_index', 'shape'], action: 'include' },
  })
  return parseLimits(data, decodePolyline6(data.shape))
}

export const limitAt = (limits: SpeedLimit[], along: number) => limits.findLast((l) => l.from <= along + 1)?.kmh ?? null
