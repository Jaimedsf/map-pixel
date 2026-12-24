import { expect, it } from 'vitest'
import { distance, type LngLat } from '../src/nav/geo'
import { Tracker, usable, type Fix } from '../src/nav/progress'
import type { Route } from '../src/nav/route'

const M = 1 / 111195
const p = (x: number, y: number): LngLat => [x * M, y * M]
const make = (coords: LngLat[]) => {
  const cum = [0]
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + distance(coords[i - 1], coords[i]))
  const length = cum[cum.length - 1]
  return { coords, cum, length, duration: 100, maneuvers: [{ kind: 'start', street: '', start: 0, duration: 100 }, { kind: 'arrive', street: '', start: length, duration: 0 }] } as unknown as Route
}
const fix = (at: LngLat, more: Partial<Fix> = {}): Fix => ({ at, accuracy: 8, speed: 12, heading: 0, ...more })

it('no retorno, não pula para a pista de volta que passa ao lado', () => {
  // Sobe 100 m, volta por uma pista a 12 m de distância e segue.
  const t = new Tracker(make([p(0, 0), p(0, 100), p(12, 100), p(12, -500)]))
  t.update(fix(p(0, 10)))
  expect(t.update(fix(p(7, 22))).along).toBeLessThan(40)
  // Parado, sem sentido conhecido, a distância percorrida ainda decide.
  expect(t.update(fix(p(8, 30), { heading: null, speed: 0 })).along).toBeLessThan(50)
})
it('uma leitura maluca não faz saltar; duas seguidas em outro trecho, sim', () => {
  const t = new Tracker(make([p(0, 0), p(0, 1000), p(500, 1000), p(500, 0)]))
  t.update(fix(p(0, 100)))
  expect(t.update(fix(p(500, 500))).along).toBeCloseTo(100, 0)
  expect(t.update(fix(p(500, 490))).along).toBeGreaterThan(1900)
})
it('descarta posição por antena', () => {
  expect(usable(fix(p(0, 0), { accuracy: 1500 }))).toBe(false)
  expect(usable(fix(p(0, 0), { accuracy: 30 }))).toBe(true)
})
