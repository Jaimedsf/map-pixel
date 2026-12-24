import type { LngLat } from '../nav/geo'
import { decodePolyline6, distance } from '../nav/geo'
import { parseValhalla, type Route } from '../nav/route'

const NOMINATIM = 'https://nominatim.openstreetmap.org'
const VALHALLA = 'https://valhalla1.openstreetmap.de'

export interface Place { name: string; detail: string; at: LngLat; cls?: string
  /** Endereço sugerido com posição só estimada: confirme com findHouse. */
  house?: { street: string; n: number }
}

const RETRY_MS = 1100

/** Motivo curto para mostrar na tela e facilitar o diagnóstico. */
export function reason(e: unknown): string {
  if (!navigator.onLine) return 'sem internet'
  const x = e as Error
  return x?.name === 'AbortError' ? 'demorou demais' : x?.message || 'erro desconhecido'
}

/** Uma queda de sinal ou erro do servidor ganha uma segunda chance; pedido recusado (4xx), não. */
export async function json(url: string, init: RequestInit = {}, signal?: AbortSignal): Promise<any> {
  for (let last = false; ; last = true) {
    // Sem AbortSignal.any: ele não existe no iOS anterior ao 17.4.
    const both = new AbortController()
    const cancel = () => both.abort()
    const timer = setTimeout(cancel, 12000)
    if (signal?.aborted) cancel()
    signal?.addEventListener('abort', cancel)
    try {
      const res = await fetch(url, { ...init, signal: both.signal })
      if (res.ok) return await res.json()
      if (last || res.status < 500) throw Object.assign(new Error(`HTTP ${res.status}`), { final: true })
    } catch (e) {
      if (last || signal?.aborted || (e as any).final) throw e
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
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

/** Abreviações que o Nominatim não entende no começo do endereço. */
export const expand = (q: string) => q.trim().replace(/^r\.?\s+/i, 'Rua ').replace(/^(p[cç]a|p[cç])\.?\s+/i, 'Praça ').replace(/^trav?\.?\s+/i, 'Travessa ')
/** "Rua X, 505, Bairro" -> "Rua X, Bairro"; CEP e nomes que são só número ficam como estão. */
export const withoutNumber = (q: string) => q.replace(/(\p{L}{3,}),?\s+(?:n[º°.]?\s*)?\d{1,5}(?=\s*(,|$))/u, '$1')

/** Só o nome da via: muita gente troca rua por avenida. */
export const coreName = (q: string) => withoutNumber(q).replace(/^(rua|avenida|av\.?|travessa|alameda|pra[cç]a|rodovia)\s+/i, '')

export async function search(text: string, near: LngLat, signal?: AbortSignal): Promise<Place[]> {
  const q = expand(text), core = coreName(q)
  const box = around([Number(near[0].toFixed(2)), Number(near[1].toFixed(2))])
  const ask = async (words: string, bounded = false): Promise<Found[]> =>
    (await nominatim('search', { q: words, limit: '10', viewbox: box.map((v) => v.toFixed(2)).join(','), ...(bounded && { bounded: '1' }) }, signal)).map(parsePlace)

  const general = await ask(q)
  const close = general.filter((p) => inside(p.at, box)).length
  if (close >= 3 || general[0]?.importance >= 0.4) return rank(general, [], box)
  let local = await ask(q, true)
  if (!close && !local.length && core !== q) local = await ask(core, true)
  if (!general.length && !local.length && core !== q) return rank(await ask(withoutNumber(q)), [], box)
  return rank(general, local, box)
}

const plain = (s = '') => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Entre as respostas, a casa com esse número nessa rua, a mais próxima da estimativa. */
export function pickHouse(found: any[], street: string, n: number, guess: LngLat): Place | null {
  const [best] = found
    .filter((x) => plain(x.address?.road) === plain(street) && parseInt(x.address?.house_number, 10) === n)
    .map((x) => ({ x, d: distance(guess, [Number(x.lon), Number(x.lat)]) })).sort((a, b) => a.d - b.d)
  if (!best) return null
  const { importance: _, ...p } = parsePlace(best.x), name = `${street}, ${n}`
  return p.name === name ? p : { ...p, name, detail: [p.name, ...p.detail.split(' · ').filter((v) => !v.startsWith(best.x.address.road))].slice(0, 3).join(' · ') }
}

/** Confirma no Nominatim um endereço que a pessoa tocou. Sem resposta, devolve a estimativa, avisando. */
export async function findHouse(p: Place): Promise<Place> {
  const { street, n } = p.house!
  const guess = (why: string): Place => ({ name: p.name, at: p.at, detail: `Posição aproximada: ${why}` })
  try {
    const box = around([Number(p.at[0].toFixed(2)), Number(p.at[1].toFixed(2))], 0.1).map((v) => v.toFixed(2)).join(',')
    const found = await nominatim('search', { q: `${street}, ${n}`, limit: '10', viewbox: box, bounded: '1' })
    return pickHouse(found, street, n, p.at) ?? guess('este número não está no mapa')
  } catch (e) { return guess(`não deu para confirmar (${reason(e)})`) }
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
