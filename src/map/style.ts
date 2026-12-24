import type { LayerSpecification, StyleSpecification } from 'maplibre-gl'
import type { Texture } from '../art/textures'
import { iconExpression, POI_CLASSES } from '../art/poi'
import { MAX_ZOOM } from '../services/tiles'
import type { Theme } from '../themes'

export const POI_LAYERS = ['poi']

const FILLS = ['land', 'grass', 'wood', 'sand', 'water'] as const

/** Texturas usadas pelo tema: nome da imagem -> receita. */
export function textures(t: Theme): Record<string, Texture> {
  const out: Record<string, Texture> = {}
  for (const k of FILLS) { const f = t[k]; if (typeof f !== 'string') out[`${t.id}/${k}`] = f }
  t.buildings.forEach((f, i) => { if (typeof f !== 'string') out[`${t.id}/building${i}`] = f })
  return out
}

const paint = (t: Theme, k: (typeof FILLS)[number], kind: 'fill' | 'background' = 'fill'): any =>
  typeof t[k] === 'string' ? { [`${kind}-color`]: t[k] } : { [`${kind}-pattern`]: `${t.id}/${k}` }

/** Sorteio estável por prédio; o último dígito do id só indica o tipo de objeto. */
function byBuilding(values: string[]): any {
  if (values.length === 1) return values[0]
  const slot = ['%', ['floor', ['/', ['to-number', ['id'], 0], 10]], values.length]
  return ['match', slot, ...values.slice(1).flatMap((v, i) => [i + 1, v]), values[0]]
}

const CLASSES = {
  path: ['path', 'track'],
  minor: ['minor', 'service', 'tertiary', 'busway', 'raceway'],
  major: ['secondary', 'primary'],
  highway: ['trunk', 'motorway'],
}
type RoadGroup = keyof typeof CLASSES
/** Largura em zoom 12, 15 e 18. */
const WIDTH: Record<RoadGroup, [number, number, number]> = { path: [0, 1.2, 7], minor: [0.6, 4.5, 26], major: [1.8, 8, 38], highway: [2.6, 10, 46] }

const width = (g: RoadGroup, extra = 0): any => ['interpolate', ['exponential', 1.6], ['zoom'],
  8, g === 'highway' ? 1 + extra / 3 : g === 'major' ? 0.4 : 0, 12, WIDTH[g][0] + extra / 2, 15, WIDTH[g][1] + extra, 18, WIDTH[g][2] + extra * 1.5]

const isClass = (list: string[]): any => ['match', ['get', 'class'], list, true, false]
const notTunnel: any = ['!=', ['get', 'brunnel'], 'tunnel']

export function buildStyle(t: Theme): StyleSpecification {
  const source = 'mapa'
  const layers: LayerSpecification[] = []
  const add = (l: any) => layers.push(l)
  const fill = (id: string, layer: string, k: (typeof FILLS)[number], filter?: any) =>
    add({ id, type: 'fill', source, 'source-layer': layer, ...(filter && { filter }), paint: { ...paint(t, k), 'fill-antialias': false } })

  add({ id: 'land', type: 'background', paint: paint(t, 'land', 'background') })
  fill('grass', 'landcover', 'grass', isClass(['grass', 'farmland', 'wetland']))
  fill('landuse-green', 'landuse', 'grass', isClass(['cemetery', 'pitch', 'garden', 'zoo', 'theme_park', 'playground', 'stadium']))
  fill('park', 'park', 'grass')
  fill('wood', 'landcover', 'wood', isClass(['wood']))
  fill('sand', 'landcover', 'sand', isClass(['sand']))
  fill('water', 'water', 'water', notTunnel)
  const waterColor = typeof t.water === 'string' ? t.water : t.water.colors[1]
  add({ id: 'waterway', type: 'line', source, 'source-layer': 'waterway', filter: notTunnel, paint: { 'line-color': waterColor, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 10, 0.6, 18, 12] } })
  add({ id: 'runway', type: 'line', source, 'source-layer': 'aeroway', minzoom: 11, filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': t.road.major, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 11, 2, 18, 60] } })

  const textured = typeof t.buildings[0] !== 'string'
  add({ id: 'building', type: 'fill', source, 'source-layer': 'building', minzoom: 13,
    paint: textured ? { 'fill-pattern': byBuilding(t.buildings.map((_, i) => `${t.id}/building${i}`)), 'fill-antialias': false } : { 'fill-color': byBuilding(t.buildings as string[]) } })
  add({ id: 'building-line', type: 'line', source, 'source-layer': 'building', minzoom: 15, paint: { 'line-color': t.buildingLine, 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 0.5, 18, 2] } })

  const road = (id: string, g: RoadGroup, color: string, extra: number) => add({
    id, type: 'line', source, 'source-layer': 'transportation', minzoom: g === 'path' ? 14 : g === 'minor' ? 12 : 6,
    filter: ['all', ['==', ['geometry-type'], 'LineString'], isClass(CLASSES[g])],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width(g, extra), 'line-opacity': ['match', ['get', 'brunnel'], 'tunnel', 0.45, 1] },
  })
  road('road-path', 'path', t.road.path, 0)
  for (const g of ['minor', 'major', 'highway'] as const) road(`road-${g}-casing`, g, t.road.casing, 2)
  for (const g of ['minor', 'major', 'highway'] as const) road(`road-${g}`, g, t.road[g], 0)
  const rail = ['all', isClass(['rail', 'transit']), notTunnel]
  add({ id: 'rail', type: 'line', source, 'source-layer': 'transportation', minzoom: 11, filter: rail, paint: { 'line-color': t.road.rail, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 18, 3] } })
  add({ id: 'rail-ties', type: 'line', source, 'source-layer': 'transportation', minzoom: 14, filter: rail, paint: { 'line-color': t.road.rail, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 3, 18, 12], 'line-dasharray': [0.25, 1] } })

  const round: any = { 'line-cap': 'round', 'line-join': 'round' }
  const w = (a: number, b: number): any => ['interpolate', ['linear'], ['zoom'], 10, a, 18, b]
  if (t.route.dotted) {
    add({ id: 'route', type: 'line', source: 'rota', layout: round, paint: { 'line-color': t.route.line, 'line-width': w(4, 10), 'line-dasharray': [0, 2] } })
  } else {
    add({ id: 'route-casing', type: 'line', source: 'rota', layout: round, paint: { 'line-color': t.route.casing, 'line-width': w(7, 20) } })
    add({ id: 'route', type: 'line', source: 'rota', layout: round, paint: { 'line-color': t.route.line, 'line-width': w(4, 14) } })
  }

  const font = [t.font.map]
  const text: any = { 'text-font': font, 'text-transform': t.font.upper ? 'uppercase' : 'none' }
  const name: any = ['get', 'name']
  const halo = (color: string, size = 1.4): any => ({ 'text-color': color, 'text-halo-color': t.label.halo, 'text-halo-width': size })
  add({ id: 'oneway', type: 'symbol', source, 'source-layer': 'transportation', minzoom: 16, filter: ['all', ['match', ['get', 'oneway'], [1, -1], true, false], isClass([...CLASSES.minor, ...CLASSES.major, ...CLASSES.highway])],
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 140, 'icon-image': `${t.id}/arrow`, 'icon-rotate': ['match', ['get', 'oneway'], -1, 180, 0], 'icon-rotation-alignment': 'map', 'icon-ignore-placement': true, 'icon-allow-overlap': true } })
  add({ id: 'water-name', type: 'symbol', source, 'source-layer': 'water_name', layout: { ...text, 'text-field': name, 'text-size': t.font.size, 'text-max-width': 6 }, paint: halo(t.label.water, 1) })
  add({ id: 'road-name', type: 'symbol', source, 'source-layer': 'transportation_name', minzoom: 14, layout: { ...text, 'symbol-placement': 'line', 'symbol-spacing': 320, 'text-field': name, 'text-size': t.font.size }, paint: halo(t.label.text) })
  add({ id: 'poi', type: 'symbol', source, 'source-layer': 'poi', minzoom: 14.5,
    filter: ['all', isClass(POI_CLASSES), ['has', 'name'], ['<=', ['get', 'rank'], ['step', ['zoom'], 6, 15.5, 14, 16.5, 40, 17.5, 9999]]],
    layout: { ...text, 'icon-image': iconExpression(`${t.id}/`), 'icon-padding': 6, 'text-field': name, 'text-size': t.font.size - 0.5, 'text-anchor': 'top', 'text-offset': [0, 1.05], 'text-max-width': 8, 'text-optional': true, 'symbol-sort-key': ['get', 'rank'] },
    paint: halo(t.label.text) })
  add({ id: 'radares', type: 'symbol', source: 'radares', minzoom: 12.5,
    layout: { ...text, 'icon-image': `${t.id}/radar`, 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 12.5, 0.6, 16, 1], 'text-field': ['step', ['zoom'], '', 15, ['get', 'kmh']], 'text-size': t.font.size, 'text-anchor': 'top', 'text-offset': [0, 1.05], 'text-optional': true },
    paint: halo(t.label.text) })
  add({ id: 'place', type: 'symbol', source, 'source-layer': 'place', maxzoom: 15.5, filter: isClass(['city', 'town', 'village', 'suburb', 'quarter', 'neighbourhood', 'country', 'state']),
    layout: { ...text, 'text-field': name, 'text-size': ['match', ['get', 'class'], ['city', 'country'], t.font.size + 8, ['town', 'state'], t.font.size + 4, t.font.size + 1], 'text-max-width': 7, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }, paint: halo(t.label.place, 1.8) })

  return {
    version: 8,
    sources: {
      [source]: { type: 'vector', tiles: ['mapa://{z}/{x}/{y}'], maxzoom: MAX_ZOOM, attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap</a>' },
      radares: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      rota: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    layers,
  }
}
