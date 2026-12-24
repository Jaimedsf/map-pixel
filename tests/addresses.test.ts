import { expect, it } from 'vitest'
import { pickHouse } from '../src/services/api'
import { AddressBook, splitNumber } from '../src/services/addresses'
import { addTo, suggest, type Entry } from '../src/services/nearby'

const M = 1 / 111195
const p = (x: number, y: number): [number, number] => [x * M, y * M]
const book = new AddressBook()
book.addStreet('Rua Norte', [p(0, 0), p(0, 1000)])
book.addStreet('Rua Leste', [p(0, 0), p(1000, 0)])
book.addHouse('100', p(12, 100)); book.addHouse('200', p(12, 200)); book.addHouse('201', p(-12, 205)); book.addHouse('300A', p(12, 300))
book.addHouse('150', p(300, 12)); book.addHouse('s/n', p(12, 400))
const me = p(0, 0)

it('separa rua e número', () => {
  expect(splitNumber('Rua Norte, 505')).toEqual({ street: 'Rua Norte', n: 505 })
  expect(splitNumber('rua norte nº 505, aldeota')).toEqual({ street: 'rua norte', n: 505 })
  expect(splitNumber('Rua 23 de Outubro 50')).toEqual({ street: 'Rua 23 de Outubro', n: 50 })
  for (const t of ['60165-121', '505', 'Rua Norte', 'av 13 de maio']) expect(splitNumber(t)).toBeNull()
})
it('acha o número exato, inclusive com letra', () => {
  expect(book.find('Rua Norte', 200, me)).toEqual({ n: 200, at: p(12, 200), exact: true })
  expect(book.find('Rua Norte', 300, me)?.exact).toBe(true)
})
it('não pega número de outra rua', () => expect(book.find('Rua Norte', 150, me)).toMatchObject({ exact: false }))
it('sem o número, usa o vizinho do mesmo lado; muito longe, nada', () => {
  expect(book.find('Rua Norte', 202, me)).toMatchObject({ n: 200, exact: false })
  expect(book.find('Rua Norte', 900, me)).toBeNull()
  expect(book.find('Rua Nenhuma', 10, me)).toBeNull()
})
it('sugere o endereço antes da rua', () => {
  const index = new Map<string, Entry>()
  addTo(index, 'street', 'Rua Norte', p(0, 500)); addTo(index, 'street', 'Rua Leste', p(500, 0))
  const [a, b] = suggest(index.values(), 'norte 200', me, book)
  expect(a).toMatchObject({ name: 'Rua Norte, 200', detail: 'Endereço', at: p(12, 200) }); expect(b.name).toBe('Rua Norte')
  expect(suggest(index.values(), 'norte 9000', me, book)[0]).toMatchObject({ name: 'Rua Norte, 9000', at: p(0, 500) })
  expect(suggest(index.values(), 'rua 200', me, book).every((x) => x.detail !== 'Endereço')).toBe(true)
})

it('confirma a casa certa: mesma rua, mesmo número, mais perto', () => {
  const x = (road: string, house_number: string, lon: number, name = '') => ({ name, lon, lat: 0, address: { road, house_number, suburb: 'Centro', city: 'Fortaleza' } })
  const found = [x('Rua Sul', '505', 0), x('Rua José', '50', 0), x('Rua José', '505', 0.05), x('Rua José', '505A', 0.001, 'Palácio')]
  expect(pickHouse(found, 'Rua Jose', 505, [0, 0])).toMatchObject({ name: 'Rua Jose, 505', detail: 'Palácio · Centro · Fortaleza', at: [0.001, 0] })
  expect(pickHouse(found, 'Rua José', 7, [0, 0])).toBeNull()
})
