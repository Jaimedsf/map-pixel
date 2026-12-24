import { afterEach, expect, it, vi } from 'vitest'
import { json, parsePlace, rank } from '../src/services/api'

const reply = (status: number) => new Response('{"a":1}', { status })
afterEach(() => vi.unstubAllGlobals())
const stub = (...steps: (Response | Error)[]) => {
  const f = vi.fn(async () => { const s = steps.shift()!; if (s instanceof Error) throw s; return s })
  vi.stubGlobal('fetch', f)
  return f
}

it('tenta de novo depois de uma queda de sinal ou erro do servidor', async () => {
  stub(new TypeError('rede'), reply(200)); expect(await json('x')).toEqual({ a: 1 })
  stub(reply(503), reply(200)); expect(await json('x')).toEqual({ a: 1 })
})
it('desiste na segunda falha', async () => {
  const f = stub(new TypeError('rede'), new TypeError('rede'))
  await expect(json('x')).rejects.toThrow('rede'); expect(f).toHaveBeenCalledTimes(2)
})
it('não repete pedido recusado nem cancelado', async () => {
  const f = stub(reply(400)); await expect(json('x')).rejects.toThrow('400'); expect(f).toHaveBeenCalledTimes(1)
  const c = new AbortController(); c.abort()
  const g = stub(new TypeError('x')); await expect(json('x', {}, c.signal)).rejects.toThrow(); expect(g).toHaveBeenCalledTimes(1)
})

it('monta nome e endereço sem repetir', () => {
  expect(parsePlace({ name: 'Theatro José de Alencar', lon: '-38.5', lat: '-3.7', type: 'theatre', importance: 0.3,
    address: { house_number: '525', road: 'Rua Liberato Barroso', suburb: 'Centro', city: 'Fortaleza', state: 'Ceará', country: 'Brasil' } }))
    .toEqual({ name: 'Theatro José de Alencar', detail: 'Rua Liberato Barroso, 525 · Centro · Fortaleza', at: [-38.5, -3.7], cls: 'theatre', importance: 0.3 })
  expect(parsePlace({ name: 'Rua A', lon: '1', lat: '2', address: { road: 'Rua A', town: 'Caucaia', state: 'Ceará' } })).toMatchObject({ detail: 'Caucaia · Ceará' })
  expect(parsePlace({ name: '', lon: '1', lat: '2', address: { road: 'Rua A', house_number: '10' } })).toMatchObject({ name: 'Rua A, 10' })
})

const box: [number, number, number, number] = [-39, -4, -38, -3]
const f = (name: string, x: number, y: number, importance = 0, detail = '') => ({ name, detail, at: [x, y] as [number, number], importance })
it('prefere o que está perto e descarta o distante sem importância', () => {
  expect(rank([f('Padaria', 81, 23)], [f('Padaria Costa', -38.5, -3.7)], box).map((p) => p.name)).toEqual(['Padaria Costa'])
})
it('mantém cidade famosa e resultado distante quando não há nada perto', () => {
  expect(rank([f('Rio de Janeiro', -43, -22, 0.8)], [f('Rua Rio de Janeiro', -38.5, -3.7)], box).map((p) => p.name)).toEqual(['Rio de Janeiro', 'Rua Rio de Janeiro'])
  expect(rank([f('Vila X', -43, -22)], [], box)).toHaveLength(1)
})
it('junta o mesmo lugar repetido', () => {
  expect(rank([f('Iguatemi', -38.4889, -3.7553), f('Iguatemi', -38.4899, -3.7551, 0, 'x'), f('Iguatemi', -38.6, -3.8, 0, 'y')], [], box)).toHaveLength(2)
})
