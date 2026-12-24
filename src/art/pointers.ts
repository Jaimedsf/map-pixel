import type { Theme } from '../themes'
import { pixelSvg, PIXEL_POINTER, SHIP_POINTER } from './pixelIcons'

export interface PointerOption {
  id: string
  name: string
  /** Personagens de frente ficam em pé; os vistos de cima giram com a direção. */
  upright?: boolean
  svg: string
}

const CAR = ['...RRRRRR...', '..RRRRRRRR..', '.KRYRRRRYRK.', '.KRRRRRRRRK.', '..RCCCCCCR..', '..RCCCCCCR..', '..RRRRRRRR..', '..RRRRRRRR..', '.KRCCCCCCRK.', '.KRRRRRRRRK.', '..RrRRRRrR..', '...rrrrrr...']
const TRUCK = ['...YYYYYY...', '..YYYYYYYY..', '.KYCCCCCCYK.', '.KYCCCCCCYK.', '..YYYYYYYY..', '..NNNNNNNN..', '..NnNNNNnN..', '.KNnNNNNnNK.', '.KNnNNNNnNK.', '..NnNNNNnN..', '..NNNNNNNN..', '..RnnnnnnR..']
const CAT = ['.O........O.', '.OO......OO.', '.OPOOOOOOPO.', '.OOOOyyOOOO.', '.OOOOOOOOOO.', '.OOKOOOOKOO.', '.OOOOPPOOOO.', '.wWWKWWKWWw.', '..OWWKKWWO..', '...OOOOOO...', '..OOOWWOOO..', '..OO.WW.OO..']
const CALICO = ['.O........K.', '.OO......KK.', '.OPOWWWWKPK.', '.OOOWWWWKKK.', '.OOOWWWWKKK.', '.OOGWWWWGKK.', '.OWWWPPWWWK.', '.wWWKWWKWWw.', '..WWWKKWWW..', '...WWWWWW...', '..OOWWWWKK..', '..OO.WW.KK..']
const KNIGHT = ['.....RR.....', '....RRRR....', '...SSSSSS...', '..SwwwwwwS..', '..SwKKKKwS..', '..SwCKKCwS..', '..SwwwwwwS..', '...SSSSSS...', '..BBBYYBBB..', '.SBBBYYBBBS.', '.S.BBBBBB.S.', '...ss..ss...']
const UFO = ['....CCCC....', '...CWCCCC...', '..CWCCCCCC..', '..CCCCCCCC..', '.SSSSSSSSSS.', 'SwwwwwwwwwwS', 'SYwwRwwYwwRS', '.ssssssssss.', '..ss.ss.ss..', '...Y.YY.Y...', '..Y..YY..Y..', '............']
const ALIEN = ['..G......G..', '...G....G...', '..GGGGGGGG..', '.GGWWGGWWGG.', 'GGGWKGGKWGGG', 'GGGGGGGGGGGG', 'GgGGGGGGGGgG', 'G.GKKKKKKG.G', 'G.GGWGGWGG.G', '..GGGGGGGG..', '...GG..GG...', '..gg....gg..']
const ROCKET = ['.....RR.....', '....RRRR....', '....RRRR....', '...WWWWWW...', '...WWCCWW...', '...WCCCCW...', '...WWCCWW...', '...WWWWWW...', '..RWWWWWWR..', '.RRwwwwwwRR.', '.R..yYYy..R.', '....OYYO....']

type Draw = (fill: string, stroke: string) => string
const view = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`
const p = (d: string, fill: string, stroke = 'none') => `<path d="${d}" fill="${fill}" stroke="${stroke}"/>`

const SHAPES = {
  arrow: (f, s) => p('M12 1.8 20.500 21 12 16.600 3.500 21Z', f, s),
  car: (f, s) => p('M5 6h2v4H5zM17 6h2v4h-2zM5 15h2v4H5zM17 15h2v4h-2z', s, f) + p('M8.500 2.500h7q2 1 2 4v12q0 2.500-2 3h-7q-2-.5-2-3v-12q0-3 2-4z', f, s) + p('M8.500 9q3.500-2 7 0l-.7 2.800H9.200zM9.200 17h5.600l.6 2H8.600z', s),
  racer: (f, s) => p('M3 5h4v5H3zM17 5h4v5h-4zM2.500 15h4.500v5.500H2.500zM17 15h4.500v5.500H17z', s, f) + p('M12 1.500l2 6 2.500 4v7l-1.500 2H9l-1.500-2v-7l2.500-4z', f, s) + p('M5 3.500h14v1.800H5zM5 20.500h14v2H5z', f, s) + p('M10.500 11h3v4h-3z', s),
  moto: (f, s) => p('M10.600 1.500h2.800v6h-2.800zM10.600 16.500h2.800v6h-2.800z', s, f) + p('M5 7.500q7-3.500 14 0v1.800q-3-.9-4.500-.3l.9 5-1.400 5h-4l-1.400-5 .9-5Q8 8.400 5 9.300z', f, s) + `<circle cx="12" cy="12" r="2.600" fill="${s}"/>`,
  plane: (f, s) => p('M12 1.500 21 20l-7-2.500L12 22l-2-4.500L3 20z', f, s) + `<path d="M12 3v14" fill="none" stroke="${s}"/>`,
  buggy: (f, s) => p('M2.500 4h4.500v6H2.500zM17 4h4.500v6H17zM2.500 14.500h4.500v6.500H2.500zM17 14.500h4.500v6.500H17z', s, f) + p('M8.500 3h7l1.500 6v9l-1.500 3h-7L7 18V9z', f, s) + `<path d="M8.500 10h7M8.500 16h7M8.500 10l7 6M15.500 10l-7 6" fill="none" stroke="${s}"/>`,
  radar: (f, s) => `<circle cx="12" cy="12" r="10.500" fill="${s}" stroke="${f}"/>` + [0, 120, 240].map((a) => `<path d="M12 9.500V2.800a9.200 9.200 0 0 1 8 4.600l-5.800 3.300a2.500 2.500 0 0 0-2.200-1.200z" transform="rotate(${a - 30} 12 12)" fill="${f}"/>`).join('') + `<circle cx="12" cy="12" r="1.600" fill="${f}"/>`,
  skull: (f, s) => p('M12 2C6.500 2 3 5.800 3 10.500c0 3 1.500 4.800 3.500 5.800V21h11v-4.700c2-1 3.500-2.800 3.500-5.800C21 5.800 17.500 2 12 2z', f, s) + `<circle cx="8.500" cy="11" r="2.300" fill="${s}"/><circle cx="15.500" cy="11" r="2.300" fill="${s}"/>` + p('M12 13.500l1.300 2.500h-2.600zM9.500 18.500v2.500M12 18.500v2.500M14.500 18.500v2.500', s, s),
  bolt: (f, s) => p('M14 1.500 4.500 13.500H11L9.500 22.500 19.500 10H13z', f, s),
  drone: (f, s) => `<path d="M6 6l12 12M18 6 6 18" stroke="${f}" stroke-width="2.500"/>` + [[5, 5], [19, 5], [5, 19], [19, 19]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.500" fill="${s}" stroke="${f}"/>`).join('') + p('M12 5.500 16 12l-1.500 5h-5L8 12z', f, s),
  hero: (f, s) => p('M7 9 3.500 21.500q4-2 8.500 0 4.500-2 8.500 0L17 9z', f, s) + `<circle cx="12" cy="7" r="5" fill="#f4c89a" stroke="${s}"/>` + p('M7 6.500q5-2 10 0v2.200q-5 1.500-10 0z', s) + p('M8.700 7h2.300v1H8.700zM13 7h2.300v1H13z', '#fff'),
} satisfies Record<string, Draw>

const pixel = (id: string, name: string, grid: string[], upright = false) => ({ id, name, upright, grid })
const vector = (id: keyof typeof SHAPES, name: string, upright = false, fill?: string) => ({ id, name, upright, fill })

const SETS: Record<string, (ReturnType<typeof pixel> | ReturnType<typeof vector>)[]> = {
  pixel: [pixel('bloco', 'Bloco', PIXEL_POINTER), pixel('carro', 'Carrinho', CAR), pixel('picape', 'Picape', TRUCK), pixel('gato', 'Gato laranja', CAT, true), pixel('tricolor', 'Gata tricolor', CALICO, true), pixel('cavaleiro', 'Cavaleiro', KNIGHT, true)],
  quadrinhos: [vector('arrow', 'Seta'), vector('car', 'Carro'), vector('moto', 'Moto', false, '#3f88c5'), vector('plane', 'Avião de papel', false, '#ffffff'), vector('hero', 'Heroína', true)],
  devastada: [vector('arrow', 'Seta'), vector('buggy', 'Buggy'), vector('moto', 'Moto'), vector('radar', 'Radiação', true), vector('skull', 'Caveira', true)],
  velocidade: [vector('arrow', 'Seta'), vector('racer', 'Fórmula'), vector('car', 'Esportivo', false, '#ff3fb4'), vector('moto', 'Moto'), vector('bolt', 'Raio', true)],
  arcade: [pixel('nave', 'Nave', SHIP_POINTER), pixel('foguete', 'Foguete', ROCKET), pixel('ovni', 'Disco voador', UFO, true), pixel('alien', 'Alien', ALIEN, true)],
  cyber: [vector('arrow', 'Seta'), vector('moto', 'Moto neon'), vector('drone', 'Drone'), vector('car', 'Carro', false, '#fff04a'), vector('skull', 'Caveira', true)],
}

export const pointersOf = (t: Theme): PointerOption[] => SETS[t.id].map((o) => ({
  id: o.id, name: o.name, upright: o.upright,
  svg: 'grid' in o ? pixelSvg(o.grid, t.pointer.stroke) : view(SHAPES[o.id](o.fill ?? t.pointer.fill, t.pointer.stroke)),
}))
export const PIXEL_GRIDS = [CAR, TRUCK, CAT, CALICO, KNIGHT, UFO, ALIEN, ROCKET]
