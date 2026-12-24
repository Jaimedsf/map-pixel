import { describe, expect, it } from 'vitest'
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec'
import { buildStyle, textures } from '../src/map/style'
import { THEMES } from '../src/themes'
import { cells } from '../src/art/textures'
import { PALETTE, PIXEL_ICONS, PIXEL_POINTER, SHIP_POINTER } from '../src/art/pixelIcons'
import { limitAt, parseLimits, parsePlaces } from '../src/services/api'

describe.each(THEMES)('mundo $name', (t) => {
  it('gera um estilo válido', () => expect(validateStyleMin(buildStyle(t) as any)).toEqual([]))
  it('declara toda textura que usa', () => {
    const used = JSON.stringify(buildStyle(t)).match(new RegExp(`${t.id}/(land|grass|wood|sand|water|building\\d)`, 'g')) ?? []
    expect(new Set(used)).toEqual(new Set(Object.keys(textures(t))))
    for (const x of Object.values(textures(t))) expect(cells(x)).toHaveLength(256)
  })
})

it('ícones de pixel são 12x12 e só usam cores da paleta', () => {
  for (const g of [...Object.values(PIXEL_ICONS), PIXEL_POINTER, SHIP_POINTER]) {
    expect(g).toHaveLength(12)
    for (const row of g) { expect(row).toHaveLength(12); for (const c of row) if (c !== '.') expect(PALETTE).toHaveProperty(c) }
  }
})

it('monta nome e endereço sem repetir', () => {
  const [a, b] = parsePlaces({ features: [
    { properties: { name: 'MASP', street: 'Avenida Paulista', housenumber: '1578', city: 'São Paulo', state: 'São Paulo', osm_value: 'museum' }, geometry: { coordinates: [1, 2] } },
    { properties: { street: 'Rua A', city: 'Santos' }, geometry: { coordinates: [1, 2] } },
  ] })
  expect(a).toEqual({ name: 'MASP', detail: 'Avenida Paulista, 1578 · São Paulo', at: [1, 2], cls: 'museum' })
  expect(b).toMatchObject({ name: 'Rua A', detail: 'Santos' })
  expect(parsePlaces({})).toEqual([])
})

it('acha o limite do trecho e aceita trechos sem dado', () => {
  const l = parseLimits({ edges: [{ begin_shape_index: 0, speed_limit: 50 }, { begin_shape_index: 1 }, { begin_shape_index: 2, speed_limit: 'unlimited' }] }, [[0, 0], [0, 0.01], [0, 0.02], [0, 0.03]])
  expect(limitAt(l, 10)).toBe(50)
  expect(limitAt(l, 1500)).toBeNull()
  expect(limitAt(l, 3000)).toBeNull()
  expect(limitAt([], 10)).toBeNull()
})
