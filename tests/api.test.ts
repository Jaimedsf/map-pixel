import { afterEach, expect, it, vi } from 'vitest'
import { json } from '../src/services/api'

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
