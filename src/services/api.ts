import type { LngLat } from '../nav/geo'
import { decodePolyline6, distance } from '../nav/geo'
import { parseValhalla, type Route } from '../nav/route'

const NOMINATIM = 'https://nominatim.openstreetmap.org'
const VALHALLA = 'https://valhalla1.openstreetmap.de'

export interface Place { name: string; detail: string; at: LngLat; cls?: string }

const RETRY_MS = 1100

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

interface Found extends Place { importance: number }

export function parsePlace(x: any): Found {
  const a = x.address ?? {}
  const street = a.road ? [a.road, a.house_number].filter(Boolean).join(', ') : ''
  const city = a.city ?? a.town ?? a.village ?? a.municipality
  const name = x.name || street || a.suburb || city || 'Ponto no mapa'
  const detail = [street, a.suburb, city, a.state, a.country]
    .filter((v, i, all) => v && v !== name && v !== a.road && all.indexOf(v) === i).slice(0, 3).join(' · ')
  return { name, detail, at: [Number(x.lon), Number(x.lat)], cls: x.type, importance: x.importance ?? 0 }
}

type Box = [west: number, south: number, east: number, north: number]
const inside = ([x, y]: LngLat, b: Box) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]
const around = ([x, y]: LngLat, d = 0.25): Box => [x - d, y - d, x + d, y + d]

/** Junta as buscas geral e local: primeiro o que é muito conhecido, depois o que está perto. */
export function rank(general: Found[], local: Found[], box: Box): Place[] {
  const near = [...general.filter((p) => inside(p.at, box)), ...local]
  const famous = general.filter((p) => !inside(p.at, box) && p.importance >= 0.4)
  const out: Place[] = []
  for (const { importance: _, ...p } of near.length ? [...famous, ...near] : general)
    if (!out.some((q) => q.name === p.name && (q.detail === p.detail || distance(q.at, p.at) < 400))) out.push(p)
  return out.slice(0, 8)
}

// Regras do Nominatim: no máximo um pedido por segundo, sem busca a cada letra e com reaproveitamento.
const cache = new Map<string, any>()
let queue: Promise<unknown> = Promise.resolve()
function nominatim(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<any> {
  const url = `${NOMINATIM}/${path}?${new URLSearchParams({ format: 'jsonv2', addressdetails: '1', 'accept-language': 'pt-BR', ...params })}`
  if (cache.has(url)) return Promise.resolve(cache.get(url))
  const job = queue.then(async () => {
    signal?.throwIfAborted()
    const data = await json(url, {}, signal)
    cache.set(url, data)
    return data
  })
  const pause = () => new Promise((r) => setTimeout(r, 1100))
  queue = job.then(pause, () => (signal?.aborted ? undefined : pause()))
  return job
}

export async function search(q: string, near: LngLat, signal?: AbortSignal): Promise<Place[]> {
  const box = around([Number(near[0].toFixed(2)), Number(near[1].toFixed(2))])
  const params = { q, limit: '10', viewbox: box.map((v) => v.toFixed(2)).join(',') }
  const general = (await nominatim('search', params, signal)).map(parsePlace) as Found[]
  let local: Found[] = []
  if (general.filter((p) => inside(p.at, box)).length < 3 && !(general[0]?.importance >= 0.4))
    local = (await nominatim('search', { ...params, bounded: '1' }, signal)).map(parsePlace)
  return rank(general, local, box)
}

export async function placeAt(at: LngLat): Promise<Place> {
  const pin: Place = { name: 'Ponto no mapa', detail: `${at[1].toFixed(5)}, ${at[0].toFixed(5)}`, at }
  try {
    const x = await nominatim('reverse', { lon: at[0].toFixed(5), lat: at[1].toFixed(5), zoom: '18' })
    if (x.error) return pin
    const { importance: _, ...p } = parsePlace(x)
    return { ...p, at }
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
