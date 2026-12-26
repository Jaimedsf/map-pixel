import { expect, it } from 'vitest'
import { ahead, toBlock } from '../src/services/car'
import { tileOf } from '../src/services/tiles'

it('põe a posição no bloco certo do mapa', () => {
  const at: [number, number] = [-38.5135, -3.7215], [x, y] = toBlock(at)
  expect([Math.floor(x), Math.floor(y)]).toEqual(tileOf(at))
})
it('manda para o carro só o começo de uma rota longa', () => {
  const line = Array.from({ length: 500 }, (_, i): [number, number] => [-38.5 + i * 0.001, -3.7])
  const sent = ahead(line)
  expect(sent.length).toBeLessThan(50)
  expect(sent.slice(0, 2)).toEqual(toBlock(line[0]))
})
