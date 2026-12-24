import type { IconKey } from './pixelIcons'

/** Categorias do OpenStreetMap / OpenMapTiles que viram ícone. As demais ficam fora do mapa. */
const GROUPS: Record<IconKey, string[]> = {
  food: ['restaurant', 'fast_food', 'food_court', 'ice_cream'],
  cafe: ['cafe', 'bakery'],
  bar: ['bar', 'pub', 'beer', 'alcohol_shop', 'nightclub', 'biergarten'],
  bed: ['lodging', 'hotel', 'hostel', 'motel', 'guest_house', 'campsite'],
  bag: ['shop', 'clothing_store', 'mall', 'department_store', 'hairdresser', 'laundry', 'car', 'electronics', 'furniture'],
  cart: ['grocery', 'supermarket', 'convenience', 'marketplace', 'greengrocer', 'butcher'],
  tree: ['park', 'garden', 'zoo', 'playground', 'dog_park', 'nature_reserve'],
  museum: ['museum', 'art_gallery', 'gallery', 'town_hall', 'townhall', 'castle', 'monument', 'courthouse'],
  theatre: ['theatre', 'cinema', 'arts_centre', 'music'],
  hospital: ['hospital', 'clinic', 'doctors', 'dentist', 'veterinary'],
  pharmacy: ['pharmacy', 'chemist'],
  school: ['school', 'college', 'university', 'library', 'kindergarten'],
  fuel: ['fuel', 'charging_station'],
  bus: ['bus', 'bus_station', 'bus_stop'],
  train: ['railway', 'station', 'subway_entrance', 'subway', 'halt', 'tram_stop'],
  bank: ['bank'],
  church: ['place_of_worship'],
  star: ['attraction', 'viewpoint', 'harbor', 'aerodrome', 'theme_park', 'artwork', 'beach'],
  ball: ['stadium', 'swimming', 'sports_centre', 'golf', 'pitch', 'fitness_centre'],
  pin: [],
}

const BY_CLASS = new Map(Object.entries(GROUPS).flatMap(([key, list]) => list.map((c) => [c, key as IconKey] as const)))
export const POI_CLASSES = [...BY_CLASS.keys()]
export const iconFor = (cls: string | undefined): IconKey => BY_CLASS.get(cls ?? '') ?? 'pin'

/** Expressão do mapa: classe do lugar -> nome da imagem. */
export const iconExpression = (prefix: string): any => ['match', ['get', 'class'],
  ...Object.entries(GROUPS).filter(([, l]) => l.length).flatMap(([key, list]) => [list, `${prefix}${key}`]), `${prefix}pin`]
