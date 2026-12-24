/** Ícones próprios em 12x12. O contorno escuro é acrescentado ao desenhar. */
export const PALETTE: Record<string, string> = {
  W: '#ffffff', w: '#d9dde6', S: '#9aa3b2', s: '#667085', K: '#2a2433', R: '#e8413c', r: '#a8242f', O: '#f58b2e',
  Y: '#ffd23f', y: '#d99a1c', G: '#4fb848', g: '#2b7a3a', B: '#3d7bf0', b: '#2450a8', C: '#6fd8f2', N: '#a5672f',
  n: '#6e3f1d', T: '#efc48a', P: '#f07fb0', V: '#8a55d6',
}

export const PIXEL_ICONS = {
  food: ['....TTTT....', '..TTOTTWTT..', '.TTWTTTTOTT.', '.TOTTTWTTTT.', 'TTTTTOTTTTTT', 'NNNNNNNNNNNN', 'GRGGRGGRGGGR', 'nnnnnnnnnnnn', 'nNnnnnnNnnnn', 'TTTTTTTTTTTT', '.yTTTTTTTTy.', '............'],
  cafe: ['...w...w....', '..w...w.....', '...w...w....', '............', 'WWWWWWWWW...', 'WnnnnnnnWWW.', 'WWWWWWWWW.W.', 'WWWWWWWWW.W.', 'WWWWWWWWWWW.', '.wWWWWWw....', '..wwwww.....', 'SSSSSSSSSS..'],
  bar: ['..WWWWWWW...', '.WWWWWWWWW..', '.YYYWYYYYY..', '.YYYYYYYYYYY', '.YwYYwYYYY.Y', '.YwYYwYYYY.Y', '.YwYYwYYYY.Y', '.YwYYwYYYY.Y', '.YwYYwYYYYYY', '.YYYYYYYYY..', '.yyyyyyyyy..', '............'],
  bed: ['............', 'N...........', 'N...........', 'NWWW........', 'NWWWBBBBBB..', 'NwwWBBBBBBBN', 'NBBBBBBBBBBN', 'NbbbbbbbbbbN', 'NNNNNNNNNNNN', 'nnnnnnnnnnnn', 'n..........n', '............'],
  bag: ['....yyyy....', '...y....y...', '...y....y...', '.OOOOOOOOOO.', '.OOyOOOOyOO.', '.OOOOOOOOOO.', '.OOOOOOOOOO.', '.OOOOOOOOOO.', '.OOOOOOOOOO.', '.OOOOOOOOOO.', '.yyyyyyyyyy.', '............'],
  cart: ['............', '..RRWWRRWWR.', '.RRWWRRWWRRW', '.RRWWRRWWRRW', '..r.w..r.w..', '..NTTTTTTN..', '..NRRGGYYN..', '..NRRGGYYN..', '.NNNNNNNNNN.', '.nNnnNnnNnn.', '.nnnnnnnnnn.', '............'],
  tree: ['....GGGG....', '..GGGGGGGG..', '.GGgGGGGGGG.', '.GGGGGGgGGG.', 'GGGGGGGGGGGG', 'GgGGGgGGGGgG', '.GGGGGGGGGG.', '.ggGGggGGgg.', '..gggNNggg..', '.....Nn.....', '.....Nn.....', '....NNnn....'],
  museum: ['.....TT.....', '...TTTTTT...', '.TTTTyyTTTT.', 'TTTTTTTTTTTT', '.yyyyyyyyyy.', '.TT.TT.TT.T.', '.TT.TT.TT.T.', '.TT.TT.TT.T.', '.TT.TT.TT.T.', '.yyyyyyyyyy.', 'TTTTTTTTTTTT', '............'],
  theatre: ['YYYYYYY.....', 'YKYYYKY.....', 'YYYYYYYRRRRR', 'YYYYYYYRRRRR', 'YKKKKKYRKRKR', 'YYKKKYYRRRRR', '.YYYYYRRRRRR', '..YYY.RRKKKR', '......RKRRRK', '.......RRRR.', '........RR..', '............'],
  hospital: ['WWWWWWWWWWWW', 'WWWWRRRRWWWW', 'WWWWRRRRWWWW', 'WWWWRRRRWWWW', 'WRRRRRRRRRRW', 'WRRRRRRRRRRW', 'WRRRRRRRRRRW', 'WWWWRRRRWWWW', 'WWWWRRRRWWWW', 'WWWWRRRRWWWW', 'wwwwwwwwwwww', '............'],
  pharmacy: ['....SSSS....', '....wwww....', '.....CC.....', '....CWWC....', '...CW..WC...', '..CW....WC..', '..CGGGGGGC..', '.CGGWGGGGGC.', '.CGGGGGWGGC.', '.CGGGGGGGGC.', '..CCCCCCCC..', '............'],
  school: ['............', '.RRRRRRRRR..', 'RRRRRRRRRWW.', 'RrrrrrrrrrW.', '.BBBBBBBBB..', 'BBBBBBBBBWW.', 'BbbbbbbbbbW.', '.GGGGGGGGG..', 'GGGGGGGGGWW.', 'GggggggggGW.', '.ggggggggg..', '............'],
  fuel: ['.RRRRRRR....', '.RCCCCCR.S..', '.RCWCCCR..S.', '.RCCCCCR..S.', '.RRRRRRRS.S.', '.RRRRRRR.SS.', '.RWWWWWR..S.', '.RRRRRRR..S.', '.RRRRRRRSSS.', '.rrrrrrr....', 'ssssssssS...', '............'],
  bus: ['.YYYYYYYYYY.', 'YYYYYYYYYYYY', 'YCCCYCCCYCCY', 'YCWCYCWCYCCY', 'YCCCYCCCYCCY', 'YYYYYYYYYYYY', 'KKKKKKKKKKKK', 'YYYYYYYYYYYW', 'yyyyyyyyyyyy', '.KsK....KsK.', '..K......K..', '............'],
  train: ['..BBBBBBBB..', '.BBBBBBBBBB.', '.BCCCBBCCCB.', '.BCWCBBCWCB.', '.BCCCBBCCCB.', '.BBBBBBBBBB.', '.BYBBBBBBYB.', '.bbbbbbbbbb.', '..ssssssss..', '..S......S..', '.S........S.', '............'],
  bank: ['...YYYYYY...', '..YYYYYYYY..', '.YYYyyyYYYY.', '.YYyYYYyYYy.', 'YYYyYYYYYYYy', 'YYYYyyyYYYYy', 'YYYYYYYyYYYy', 'YYYyYYYyYYYy', '.YYYyyyYYYy.', '.YYYYYYYYyy.', '..yyyyyyyy..', '............'],
  church: ['.....YY.....', '....YYYY....', '.....YY.....', '.....YY.....', '....BBBB....', '...BBBBBB...', '..BBBBBBBB..', '..WWWCCWWW..', '..WWWCCWWW..', '..WWNNNNWW..', '..WWNnnNWW..', '..wwNnnNww..'],
  star: ['.....YY.....', '.....YY.....', '....YYYY....', '....YWYY....', 'YYYYYWYYYYYY', '.YYYYYYYYYY.', '..YYYYYYYy..', '...YYYYYy...', '..YYYYYYYy..', '..YYYyyYYy..', '.YYy....yYy.', '.yy......yy.'],
  ball: ['...WWWWWW...', '..WWWKKWWW..', '.WWWKKKKWWW.', 'WWWWKKKKWWWW', 'KKWWWKKWWWKK', 'KKKWWWWWWKKK', 'KKWWWWWWWWKK', 'WWWWWWWWWWWW', '.WWKKWWKKWW.', '..wKKKWKKw..', '...wwwwww...', '............'],
  pin: ['...RRRRRR...', '..RRRRRRRR..', '.RRRWWWWRRR.', '.RRRWWWWRRR.', '.RRRWWWWRRR.', '.RRRRRRRRRR.', '..RRRRRRRr..', '...RRRRRr...', '....RRRr....', '....RRRr....', '.....Rr.....', '.....Rr.....'],
} as const satisfies Record<string, readonly string[]>

export type IconKey = keyof typeof PIXEL_ICONS

export const RADAR_ICON = ['............', '.YYYYYYYYYY.', '.YKKKKYYRYY.', '.YKCCKYYYYY.', '.YKCWKYYYYY.', '.YKKKKYYYYY.', '.yyyyyyyyyy.', '.....SS.....', '.....Ss.....', '.....Ss.....', '.....Ss.....', '....SSss....']
export const PIXEL_POINTER = ['.....WW.....', '....WWWW....', '...WWWWWW...', '..WWWWWWWW..', '..WWWWWWWW..', '.WWWWWWWWWW.', '.WWWWWWWWWW.', '.WWWWWWWWWW.', '.WWWWWWWWWW.', '.wwwwwwwwww.', '..wwwwwwww..', '............']
export const SHIP_POINTER = ['.....RR.....', '.....WW.....', '....WWWW....', '....WCCW....', '....WCCW....', '.R..WWWW..R.', '.W.WWWWWW.W.', '.WWWWRRWWWW.', 'WWWWWRRWWWWW', 'WwwWWWWWWwwW', 'R..wSwwSw..R', '....OY.YO...']

/** SVG de uma grade de pixels com contorno de uma célula. */
export function pixelSvg(grid: readonly string[], outline = '#1b1722'): string {
  const w = grid[0].length, h = grid.length
  const on = (x: number, y: number) => (grid[y]?.[x] ?? '.') !== '.'
  let dark = '', body = ''
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
    const px = `x="${x + 1}" y="${y + 1}" width="1.02" height="1.02"`
    if (on(x, y)) body += `<rect ${px} fill="${PALETTE[grid[y][x]]}"/>`
    else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) dark += `<rect ${px}/>`
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w + 2} ${h + 2}" shape-rendering="crispEdges"><g fill="${outline}">${dark}</g>${body}</svg>`
}

export function drawPixelIcon(grid: readonly string[], cell: number, outline: string): ImageData {
  const w = grid[0].length, h = grid.length
  const c = document.createElement('canvas')
  c.width = (w + 2) * cell
  c.height = (h + 2) * cell
  const g = c.getContext('2d')!
  const paint = (dx: number, dy: number, fill?: string) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (grid[y][x] === '.') continue
      g.fillStyle = fill ?? PALETTE[grid[y][x]]
      g.fillRect((x + 1 + dx) * cell, (y + 1 + dy) * cell, cell, cell)
    }
  }
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) paint(dx, dy, outline)
  paint(0, 0)
  return g.getImageData(0, 0, c.width, c.height)
}
