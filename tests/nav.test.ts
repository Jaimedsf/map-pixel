import { describe, expect, it } from 'vitest'
import { bearing, decodePolyline6, distance, type LngLat } from '../src/nav/geo'
import { parseValhalla, type Route } from '../src/nav/route'
import { Tracker } from '../src/nav/progress'
import { Announcer, COPILOTS, spokenDistance } from '../src/nav/copilots'
import { formatDistance, formatDuration } from '../src/nav/format'

const M = 1 / 111195 // graus por metro no equador
const p = (x: number, y: number): LngLat => [x * M, y * M]

function makeRoute(coords: LngLat[], turns: { at: number; kind: Route['maneuvers'][0]['kind'] }[]): Route {
  const cum = [0]
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + distance(coords[i - 1], coords[i]))
  return {
    coords, cum, length: cum.at(-1)!, duration: cum.at(-1)! / 10,
    maneuvers: turns.map((t) => ({ kind: t.kind, street: 'Rua B', start: cum[t.at], index: t.at, duration: 0 })),
  }
}
const L = makeRoute([p(0, 0), p(0, 1000), p(1000, 1000)], [
  { at: 0, kind: 'start' }, { at: 1, kind: 'right' }, { at: 2, kind: 'arrive' },
])

describe('geo', () => {
  it('decodifica polyline6', () => {
    expect(decodePolyline6('_izlhA~rlgdF_{geC~ywl@')).toEqual([[-120.2, 38.5], [-120.95, 40.7]])
  })
  it('mede distância e direção', () => {
    expect(distance(p(0, 0), p(300, 400))).toBeCloseTo(500, 0)
    expect(bearing(p(0, 0), p(100, 0))).toBeCloseTo(90, 1)
    expect(bearing(p(0, 0), p(-100, 0))).toBeCloseTo(270, 1)
  })
})

describe('parseValhalla', () => {
  it('lê manobras, ruas e distâncias', () => {
    const r = parseValhalla({
      trip: { status: 0, summary: { length: 1, time: 60 }, legs: [{ shape: '_izlhA~rlgdF_{geC~ywl@', maneuvers: [
        { type: 1, begin_shape_index: 0, street_names: ['Rua A'], time: 60 },
        { type: 26, begin_shape_index: 1, roundabout_exit_count: 2, time: 0 },
        { type: 4, begin_shape_index: 1, time: 0 },
      ] }] },
    })
    expect(r.maneuvers.map((m) => m.kind)).toEqual(['start', 'roundabout', 'arrive'])
    expect(r.maneuvers[0].street).toBe('Rua A')
    expect(r.maneuvers[1].exit).toBe(2)
    expect(r.maneuvers[1].start).toBeCloseTo(r.length, 3)
    expect(r.duration).toBe(60)
  })
  it('recusa resposta sem rota', () => {
    expect(() => parseValhalla({ error: 'No path' })).toThrow()
  })
})

describe('Tracker', () => {
  it('prende a posição à rota e acha a próxima manobra', () => {
    const s = new Tracker(L).update({ at: p(8, 400), accuracy: 5 })
    expect(s.along).toBeCloseTo(400, 0)
    expect(s.toNext).toBeCloseTo(600, 0)
    expect(s.next.kind).toBe('right')
    expect(s.remaining).toBeCloseTo(1600, 0)
    expect(s.offRoute).toBe(false)
  })
  it('não pula para a volta quando a rota passa duas vezes na mesma rua', () => {
    const t = new Tracker(makeRoute([p(0, 0), p(0, 1000), p(4, 1000), p(4, 0)], [
      { at: 0, kind: 'start' }, { at: 1, kind: 'uturn' }, { at: 3, kind: 'arrive' },
    ]))
    t.update({ at: p(0, 100), accuracy: 5 })
    expect(t.update({ at: p(4, 120), accuracy: 5 }).along).toBeCloseTo(120, 0)
  })
  it('só acusa desvio depois de três leituras ruins seguidas', () => {
    const t = new Tracker(L)
    t.update({ at: p(0, 100), accuracy: 5 })
    const far = { at: p(-150, 120), accuracy: 5 }
    expect(t.update(far).offRoute).toBe(false)
    expect(t.update(far).offRoute).toBe(false)
    expect(t.update({ at: p(0, 130), accuracy: 5 }).offRoute).toBe(false)
    t.update(far); t.update(far)
    expect(t.update(far).offRoute).toBe(true)
  })
  it('ignora desvio dentro do erro do GPS', () => {
    const t = new Tracker(L)
    for (let i = 0; i < 5; i++) expect(t.update({ at: p(-80, 100), accuracy: 100 }).offRoute).toBe(false)
  })
  it('chega ao destino, mas não por passar perto dele no começo', () => {
    const loop = makeRoute([p(0, 0), p(0, 500), p(10, 500), p(10, 0)], [{ at: 0, kind: 'start' }, { at: 3, kind: 'arrive' }])
    expect(new Tracker(loop).update({ at: p(5, 0), accuracy: 5 }).arrived).toBe(false)
    const t = new Tracker(L)
    for (let y = 0; y <= 1000; y += 100) t.update({ at: p(0, y), accuracy: 5 })
    for (let x = 0; x < 1000; x += 100) expect(t.update({ at: p(x, 1000), accuracy: 5 }).arrived).toBe(false)
    expect(t.update({ at: p(990, 1000), accuracy: 5 }).arrived).toBe(true)
  })
  it('volta a encontrar a rota depois de um buraco no GPS', () => {
    const t = new Tracker(L)
    t.update({ at: p(0, 100), accuracy: 5 })
    let s = t.update({ at: p(800, 1000), accuracy: 5 })
    s = t.update({ at: p(810, 1000), accuracy: 5 })
    expect(s.along).toBeCloseTo(1810, 0)
    expect(s.offRoute).toBe(false)
  })
})

describe('Copilotos', () => {
  it('anuncia longe e perto, uma vez cada', () => {
    const t = new Tracker(L), a = new Announcer(COPILOTS[0]), said: string[] = []
    for (let y = 0; y <= 990; y += 10) {
      const line = a.next(t.update({ at: p(0, y), accuracy: 5 }), 12)
      if (line) said.push(line)
    }
    expect(said).toHaveLength(2)
    expect(said[0]).toMatch(/metros.*direita.*Rua B/)
    expect(said[1]).not.toMatch(/metros/)
  })
  it('todos os copilotos falam todas as manobras sem buracos', () => {
    for (const c of COPILOTS) for (const s of [c.hello, c.arrive, c.reroute, c.far('300 metros', 'vire à direita'), c.near('vire à direita')])
      expect(s).toMatch(/\S/)
  })
  it('fala distâncias arredondadas', () => {
    expect(spokenDistance(287)).toBe('300 metros')
    expect(spokenDistance(1000)).toBe('1 quilômetro')
    expect(spokenDistance(1530)).toBe('1,5 quilômetros')
  })
})

describe('formatos', () => {
  it('usa padrão brasileiro', () => {
    expect(formatDistance(184)).toBe('180 m')
    expect(formatDistance(998)).toBe('1 km')
    expect(formatDistance(1440)).toBe('1,4 km')
    expect(formatDistance(23400)).toBe('23 km')
    expect(formatDuration(20)).toBe('1 min')
    expect(formatDuration(3599)).toBe('1 h')
    expect(formatDuration(4000)).toBe('1 h 7 min')
  })
})
