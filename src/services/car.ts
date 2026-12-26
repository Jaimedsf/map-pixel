import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import type { PointerOption } from '../art/pointers'
import type { LngLat } from '../nav/geo'
import type { Kind } from '../nav/route'
import type { Theme } from '../themes'
import { Device } from './native'
import { tile, tileOf } from './tiles'

/**
 * Tela do CarPlay. O iPhone faz as contas e manda o que mostrar; ios/App/App/CarPlay.swift desenha.
 * As posições vão em blocos do mapa no zoom 14 (x e y com fração), prontas para desenhar.
 */
const Z = 14
/** Quanto da rota vai para a tela, em blocos (cerca de 1,8 km). */
const REACH = 0.74

export const toBlock = ([lon, lat]: LngLat): [number, number] => {
  const n = 2 ** Z, r = (lat * Math.PI) / 180
  return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n]
}

export interface CarTile { x: number; y: number; water: number[][]; grass: number[][]; wood: number[][]; sand: number[][]; roads: { size: number; line: number[] }[] }
const AREAS: Record<string, 'grass' | 'wood' | 'sand'> = { grass: 'grass', farmland: 'grass', wetland: 'grass', wood: 'wood', sand: 'sand' }
const SIZES: Record<string, number> = { motorway: 3, trunk: 3, primary: 2, secondary: 2, tertiary: 1, minor: 0 }

/** Do bloco do mapa, só o que ajuda quem dirige: água, verde, areia e ruas de carro. */
export function readCarTile(data: ArrayBuffer, x: number, y: number): CarTile {
  const { layers } = new VectorTile(new PbfReader(new Uint8Array(data)))
  const out: CarTile = { x, y, water: [], grass: [], wood: [], sand: [], roads: [] }
  const each = (name: string, fn: (p: Record<string, any>, lines: number[][]) => void) => {
    const l = layers[name]
    for (let i = 0; l && i < l.length; i++) {
      const f = l.feature(i)
      fn(f.properties, f.loadGeometry().map((ring) => ring.flatMap((q) => [q.x / l.extent, q.y / l.extent])))
    }
  }
  each('water', (p, rings) => { if (p.class !== 'swimming_pool') out.water.push(...rings) })
  each('park', (_, rings) => out.grass.push(...rings))
  each('landcover', (p, rings) => { const k = AREAS[p.class]; if (k) out[k].push(...rings) })
  each('transportation', (p, lines) => { const size = SIZES[p.class]; if (size !== undefined) for (const line of lines) out.roads.push({ size, line }) })
  return out
}

/** O pedaço da rota que cabe na tela, a partir de você. */
export function ahead(coords: LngLat[], max = 200): number[] {
  const out: number[] = []
  let length = 0
  for (let i = 0; i < coords.length && i < max && length < REACH; i++) {
    const b = toBlock(coords[i])
    if (i) length += Math.hypot(b[0] - out[out.length - 2], b[1] - out[out.length - 1])
    out.push(...b)
  }
  return out
}

async function png(svg: string, size = 48): Promise<string> {
  const img = new Image()
  img.src = `data:image/svg+xml,${encodeURIComponent(svg.replace('<svg', `<svg width="${size}" height="${size}"`))}`
  await img.decode()
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const g = c.getContext('2d')!
  g.imageSmoothingEnabled = false
  g.drawImage(img, 0, 0, size, size)
  return c.toDataURL('image/png').split(',')[1]
}

const colors = (f: Theme['land']) => (typeof f === 'string' ? [f] : f.colors)

export interface Guide { kind: Kind; street: string; toNext: number; index: number; remaining: number; time: number }

let on = false
let look: { theme: Theme; pointer: PointerOption } | null = null
let spot: { at: LngLat; heading: number } | null = null
let trip: { name: string; to: LngLat; length: number; duration: number } | null = null
let alerting = false
let voice = true
const sent = new Set<string>()
const send = (kind: string, data: object = {}) => { if (on) void Device.car({ kind, ...data }).catch(() => {}) }

async function dress() {
  if (!on || !look) return
  const { theme: t, pointer } = look
  const sprite = await png(pointer.svg).catch(() => '')
  if (look.theme !== t || look.pointer !== pointer) return
  send('style', {
    dark: t.dark, bg: t.ui.bg, sprite, route: t.route.line, routeCasing: t.route.casing, casing: t.road.casing,
    land: colors(t.land), water: colors(t.water), grass: colors(t.grass), wood: colors(t.wood), sand: colors(t.sand),
    roads: [t.road.minor, t.road.minor, t.road.major, t.road.highway],
  })
}

function blocks(at: LngLat) {
  const [cx, cy] = tileOf(at)
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const x = cx + dx, y = cy + dy, key = `${x}/${y}`
    if (sent.has(key)) continue
    sent.add(key)
    tile([Z, x, y]).then((d) => send('tile', readCarTile(d, x, y))).catch(() => sent.delete(key))
  }
  // A tela do carro só guarda os blocos em volta.
  for (const key of sent) { const [x, y] = key.split('/').map(Number); if (Math.abs(x - cx) > 2 || Math.abs(y - cy) > 2) sent.delete(key) }
}

export const car = {
  open: () => on,
  /** Liga os toques da tela do carro às ações do app. */
  start(act: { end: () => void; voice: () => void; list: () => void; go: (index: number) => void }) {
    if (!__IOS__) return
    void Device.addListener('car', (e) => {
      on = e.on
      sent.clear()
      if (!on) return
      void dress()
      send('voice', { voice })
      act.list()
      if (trip) send('trip', trip)
      if (spot) car.me(spot.at, spot.heading)
    })
    void Device.addListener('carEnd', act.end)
    void Device.addListener('carVoice', act.voice)
    void Device.addListener('carList', act.list)
    void Device.addListener('carGo', (g) => act.go(g.index))
  },
  look(theme: Theme, pointer: PointerOption) { if (__IOS__) { look = { theme, pointer }; void dress() } },
  me(at: LngLat, direction: number | null, line: LngLat[] = []) {
    if (!__IOS__) return
    const heading = direction ?? spot?.heading ?? 0
    spot = { at, heading }
    if (!on) return
    blocks(at)
    send('me', { at: toBlock(at), heading, line: ahead(line), scale: Math.cos((at[1] * Math.PI) / 180) })
  },
  trip(name: string, to: LngLat, length: number, duration: number) { if (__IOS__) { trip = { name, to, length, duration }; send('trip', trip) } },
  guide({ kind, ...g }: Guide) { if (__IOS__) send('guide', { ...g, turn: kind }) },
  voice(v: boolean) { if (__IOS__) { voice = v; send('voice', { voice }) } },
  /** Últimos destinos, na ordem em que `go` os recebe. */
  places(list: { name: string; detail: string }[]) { if (__IOS__) send('places', { list }) },
  notice(text: string) { if (__IOS__) send('notice', { text }) },
  alert(title: string, detail: string) { if (__IOS__) { alerting = true; send('alert', { title, detail }) } },
  calm() { if (__IOS__ && alerting) { alerting = false; send('calm') } },
  end(arrived: boolean) { if (__IOS__ && trip) { trip = null; send('end', { arrived }) } },
}
