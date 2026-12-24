import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { TILES } from '../map/style'
import { distance, type LngLat } from '../nav/geo'
import { AddressBook, splitNumber } from './addresses'
import type { Place } from './api'

/** Índice local de lugares e ruas, montado com os blocos do próprio mapa. Nada do que é digitado sai do celular. */
export interface Entry { name: string; words: string[]; at: LngLat[]; cls?: string; kind: 'poi' | 'street' | 'place' }

const Z = 14, RINGS = 2
const SKIP = new Set(['bus', 'bicycle_rental', 'bicycle_parking', 'parking', 'atm', 'recycling', 'waste_basket', 'toilets', 'entrance', 'gate'])
const SHORT: Record<string, string> = { r: 'rua', av: 'avenida', ave: 'avenida', pca: 'praca', pc: 'praca', trav: 'travessa', al: 'alameda', dr: 'doutor', dra: 'doutora', gen: 'general', cel: 'coronel', cap: 'capitao', prof: 'professor', pe: 'padre', sen: 'senador', des: 'desembargador', gov: 'governador', pres: 'presidente', sto: 'santo', sta: 'santa', s: 'sao', shop: 'shopping', teatro: 'theatro' }

export const words = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)

const TYPES = new Set(['rua', 'avenida', 'travessa', 'alameda', 'praca', 'rodovia', 'vila'])
const LINKS = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

/** Quão bem o nome atende ao texto: 0 não atende, 3 começa igual. */
export function match(typed: string[], name: string[]): number {
  const hits = (t: string) => name.findIndex((w) => w.startsWith(t) || (SHORT[t] !== undefined && w === SHORT[t]))
  let first = -1
  for (const [i, t] of typed.entries()) {
    const at = hits(t)
    // Número da casa e tipo de via trocado não eliminam a rua certa.
    if (at < 0) { if (i > 0 && /^\d+$/.test(t)) continue; if (typed.length > 1 && i < typed.length - 1 && (TYPES.has(SHORT[t] ?? t) || LINKS.has(t))) continue; return 0 }
    if (first < 0 && !(LINKS.has(t))) first = at
  }
  if (first < 0) return 0
  return first === 0 ? 3 : first === 1 && TYPES.has(name[0]) ? 3 : 2
}

const nearest = (at: LngLat[], me: LngLat) => {
  let best = at[0], d = Infinity
  for (const p of at) { const q = distance(me, p); if (q < d) { d = q; best = p } }
  return { at: best, d }
}

export function suggest(entries: Iterable<Entry>, text: string, me: LngLat, book?: AddressBook, limit = 7): Place[] {
  const all = [...entries], split = book && splitNumber(text)
  const houses: Place[] = []
  if (split && words(split.street).some((w) => !TYPES.has(SHORT[w] ?? w) && !LINKS.has(w))) {
    for (const { e, at } of ranked(all.filter((e) => e.kind === 'street'), split.street, me).slice(0, 3))
      houses.push({ name: `${e.name}, ${split.n}`, detail: 'Endereço', at: book!.find(e.name, split.n, me)?.at ?? at, house: { street: e.name, n: split.n } })
  }
  const rest = ranked(all, text, me).map(({ e, at }) => ({ name: e.name, detail: e.kind === 'street' ? 'Rua ou avenida' : e.kind === 'place' ? 'Bairro ou cidade' : '', at, cls: e.cls }))
  return [...houses, ...rest].slice(0, limit)
}

function ranked(entries: Iterable<Entry>, text: string, me: LngLat) {
  const typed = words(text)
  if (!typed.length) return []
  const found: { e: Entry; score: number; at: LngLat; d: number }[] = []
  for (const e of entries) {
    const score = match(typed, e.words)
    if (score) found.push({ e, score, ...nearest(e.at, me) })
  }
  return found.sort((a, b) => b.score - a.score || a.d - b.d)
}

export const tileOf = ([lon, lat]: LngLat, z = Z): [number, number] => {
  const n = 2 ** z, r = (lat * Math.PI) / 180
  return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n)]
}

/** Lugares de mesmo nome (redes de lojas) ficam separados; trechos da mesma rua ficam juntos. */
export function addTo(index: Map<string, Entry>, kind: Entry['kind'], name: string, at: LngLat, cls?: string) {
  const key = kind === 'poi' ? `${name}|${at[0].toFixed(3)}|${at[1].toFixed(3)}` : `${kind}|${name}`
  const old = index.get(key)
  if (!old) index.set(key, { name, words: words(name), at: [at], cls, kind })
  else if (kind === 'street') old.at.push(at)
}

export function readTile(data: ArrayBuffer, x: number, y: number, index: Map<string, Entry>) {
  const tile = new VectorTile(new PbfReader(new Uint8Array(data)))
  for (const [layer, kind] of [['poi', 'poi'], ['transportation_name', 'street'], ['place', 'place']] as const) {
    const l = tile.layers[layer]
    for (let i = 0; l && i < l.length; i++) {
      const f = l.feature(i), p = f.properties as Record<string, any>
      if (!p.name || SKIP.has(p.class)) continue
      const g = f.toGeoJSON(x, y, Z).geometry as any
      const line: LngLat[] | null = g.type === 'LineString' ? g.coordinates : g.type === 'MultiLineString' ? g.coordinates[0] : null
      const at = line ? line[line.length >> 1] : g.type === 'MultiPoint' ? g.coordinates[0] : g.coordinates
      if (line) for (const part of g.type === 'LineString' ? [g.coordinates] : g.coordinates) book.addStreet(String(p.name), part)
      if (typeof at?.[0] === 'number') addTo(index, kind, String(p.name), at, kind === 'poi' ? p.class : undefined)
    }
  }
  const h = tile.layers.housenumber
  for (let i = 0; h && i < h.length; i++) {
    const f = h.feature(i), g = f.toGeoJSON(x, y, Z).geometry as any
    for (const at of g.type === 'Point' ? [g.coordinates] : g.type === 'MultiPoint' ? g.coordinates : []) book.addHouse(String(f.properties.housenumber), at)
  }
}

export const book = new AddressBook()
const index = new Map<string, Entry>()
const loaded = new Set<string>()
let template: Promise<string> | undefined

export const entries = () => index.values()

/** Baixa os blocos em volta, do centro para fora. Avisa a cada anel pronto. */
export async function loadNearby([lon, lat]: LngLat, onRing: () => void): Promise<void> {
  template ??= fetch(TILES).then((r) => r.json()).then((j) => j.tiles[0] as string)
  template.catch(() => { template = undefined })
  const url = await template, [cx, cy] = tileOf([lon, lat])
  for (let ring = 0; ring <= RINGS; ring++) {
    const jobs: Promise<void>[] = []
    for (let dx = -ring; dx <= ring; dx++) for (let dy = -ring; dy <= ring; dy++) {
      const x = cx + dx, y = cy + dy, key = `${x}/${y}`
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring || loaded.has(key)) continue
      loaded.add(key)
      jobs.push(fetch(url.replace('{z}', String(Z)).replace('{x}', String(x)).replace('{y}', String(y)))
        .then(async (r) => { if (r.ok) readTile(await r.arrayBuffer(), x, y, index); else if (r.status !== 404) loaded.delete(key) })
        .catch(() => { loaded.delete(key) }))
    }
    await Promise.all(jobs)
    if (jobs.length) { book.refresh(); onRing() }
  }
}
