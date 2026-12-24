import { afterEach, expect, it, vi } from 'vitest'
import { distance, type LngLat } from '../src/nav/geo'
import { Tracker, type Fix } from '../src/nav/progress'
import type { Route } from '../src/nav/route'
import { RATES, simulate } from '../src/services/device'
import { radarAhead, simulatedSpeed, speeding, type RadarOnRoute } from '../src/services/radars'

// Quarteirões de 100 m em zigue-zague: o caso difícil para quem anda aos saltos.
const M = 1 / 111195
const coords: LngLat[] = Array.from({ length: 41 }, (_, i) => [Math.ceil(i / 2) * 100 * M, Math.floor(i / 2) * 100 * M])
const cum = [0]
for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + distance(coords[i - 1], coords[i]))
const length = cum[cum.length - 1]
const route = { coords, cum, length, duration: 400, maneuvers: cum.map((start, i) => ({ kind: i === 0 ? 'start' : i === 40 ? 'arrive' : 'left', street: '', start, duration: 10 })) } as unknown as Route
afterEach(() => { vi.useRealTimers() })

const seconds = (rate: number) => {
  vi.useFakeTimers()
  const tracker = new Tracker(route)
  let arrived = false, seen = new Set<unknown>()
  const sim = simulate(route, (f: Fix) => { const p = tracker.update(f); expect(p.offRoute).toBe(false); expect(f.speed!).toBeLessThanOrEqual(16); seen.add(p.next); arrived ||= p.arrived })
  sim.rate = rate
  let t = 0
  while (!arrived && t < 2000) { vi.advanceTimersByTime(200); t += 0.2 }
  sim.stop(); vi.useRealTimers()
  expect(arrived).toBe(true); expect(seen.size).toBe(40)
  return t
}

it('cada velocidade encurta a viagem na proporção, sem sair da rota nem pular curva', () => {
  const base = seconds(1)
  for (const r of RATES.slice(1)) expect(base / seconds(r) / r).toBeGreaterThan(0.85)
})

it.each(RATES)('na simulação a %ix, o alerta aparece e some antes do radar', (rate) => {
  vi.useFakeTimers()
  const line: LngLat[] = [[0, 0], [0, 3000 * M]], len = distance(line[0], line[1])
  const straight = { coords: line, cum: [0, len], length: len, duration: 200, maneuvers: [{ kind: 'start', start: 0 }, { kind: 'arrive', start: len }] } as unknown as Route
  const radar: RadarOnRoute = { at: [0, 1500 * M], kmh: 60, along: 1500 }, seen: string[] = []
  const tracker = new Tracker(straight)
  let last: RadarOnRoute | null = null
  let sim: ReturnType<typeof simulate> | undefined
  sim = simulate(straight, (f) => {
    const { along } = tracker.update(f), r = (last = radarAhead([radar], along, f.speed!, last))
    if (sim) sim.cruise = simulatedSpeed(80, r, along)
    const now = !r ? 'livre' : speeding(r, 80, Math.round(f.speed! * 3.6)) ? 'reduza' : 'ok'
    if (seen[seen.length - 1] !== now) seen.push(now)
  })
  sim.rate = rate
  vi.advanceTimersByTime(130000 / rate)
  sim.stop()
  expect(seen.join(' ')).toMatch(/^livre (ok )?reduza ok livre$/)
})
