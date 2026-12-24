import { expect, it } from 'vitest'
import { distance, type LngLat } from '../src/nav/geo'
import type { Route } from '../src/nav/route'
import { radarAhead, radarsAlong, simulatedSpeed, speeding } from '../src/services/radars'
import { trim } from '../src/services/saved'
import { MAX_TILES, pool, tileOf, tilesAlong, tilesAround } from '../src/services/tiles'

const M = 1 / 111195
const p = (x: number, y: number): LngLat => [x * M, y * M]
const make = (coords: LngLat[]) => {
  const cum = [0]
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + distance(coords[i - 1], coords[i]))
  const m = (index: number, kind: string, duration: number) => ({ kind, street: '', index, start: cum[index], duration })
  return { coords, cum, length: cum[cum.length - 1], duration: 300, maneuvers: [m(0, 'start', 100), m(1, 'left', 200), m(coords.length - 1, 'arrive', 0)] } as unknown as Route
}

it('o caminho salvo cobre a rota inteira, sem repetir blocos e dentro do teto', () => {
  const coords: LngLat[] = [[-38.5135, -3.7215], [-38.3, -3.9], [-38.1306, -4.1797]], tiles = tilesAlong(coords)
  const has = new Set(tiles.map((t) => t.join('/')))
  expect(has.size).toBe(tiles.length)
  for (let i = 1; i < coords.length; i++) for (let k = 0; k <= 200; k++) {
    const at: LngLat = [coords[i - 1][0] + ((coords[i][0] - coords[i - 1][0]) * k) / 200, coords[i - 1][1] + ((coords[i][1] - coords[i - 1][1]) * k) / 200]
    for (const z of [6, 10, 13, 14]) expect(has).toContain([z, ...tileOf(at, z)].join('/'))
  }
  expect(tiles.length).toBeLessThan(500)
  expect(tilesAlong([[-38.5, -3.7], [-46.6, -23.5]]).length).toBe(MAX_TILES)
  expect(tilesAround([-38.5135, -3.7215], 15).length).toBeLessThan(400)
})
it('nunca passa de 4 pedidos ao mesmo tempo', async () => {
  let now = 0, peak = 0, n = 0
  await pool(Array.from({ length: 30 }, (_, i) => i), async () => { peak = Math.max(peak, ++now); await new Promise((r) => setTimeout(r, 1)); now--; n++ })
  expect([peak, n]).toEqual([4, 30])
})
it('acha os radares do caminho, junta os da mesma travessia e ignora os de outras ruas', () => {
  const r = make([p(0, 0), p(0, 1000), p(1000, 1000)])
  const list = radarsAlong(r, [{ at: p(700, 1008), kmh: 60 }, { at: p(6, 500), kmh: 50 }, { at: p(-6, 505), kmh: 50 }, { at: p(60, 500), kmh: 40 }])
  expect(list.map((x) => [Math.round(x.along), x.kmh])).toEqual([[500, 50], [1700, 60]])
  expect(radarAhead(list, 150, 10)).toBeNull()
  expect(radarAhead(list, 210, 10)?.kmh).toBe(50)
  expect(radarAhead(list, 1200, 27)?.kmh).toBe(60)
  expect(radarAhead(list, 1701, 27)).toBeNull()
})
it('retoma a rota salva de onde a pessoa está', () => {
  const route = make([p(0, 0), p(0, 1000), p(0, 2000), p(0, 3000)]), limits = [{ from: 0, kmh: 40 }, { from: 2000, kmh: 60 }]
  const t = trim({ route, limits }, p(10, 1990))!
  expect(t.route.length).toBeCloseTo(1000, 0)
  expect(t.route.maneuvers.map((m) => [m.kind, m.index])).toEqual([['start', 0], ['arrive', 1]])
  expect(t.route.duration).toBeCloseTo(100, 0)
  expect(t.limits.map((l) => Math.round(l.from))).toEqual([0, 0])
  expect(trim({ route, limits }, p(900, 1000))).toBeNull()
})
it('alerta só acima do limite, usando o da via quando o radar não tem', () => {
  const r = { at: p(0, 0), kmh: 60, along: 500 }
  expect(speeding(r, 80, 61)).toBe(60)
  expect(speeding(r, 80, 60)).toBeNull()
  expect(speeding({ ...r, kmh: null }, 50, 58)).toBe(50)
  expect(speeding({ ...r, kmh: null }, null, 120)).toBeNull()
  expect(speeding(null, 50, 90)).toBeNull()
})
it('o carro simulado passa do limite e freia antes do radar', () => {
  const r = { at: p(0, 0), kmh: 60, along: 500 }, kmh = (along: number) => Math.round(simulatedSpeed(80, r, along) * 3.6)
  expect([kmh(250), kmh(400), Math.round(simulatedSpeed(null, null, 0) * 3.6)]).toEqual([72, 57, 58])
})
