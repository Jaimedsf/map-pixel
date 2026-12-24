import { cells, type Texture } from '../art/textures'
import { pixelSvg } from '../art/pixelIcons'
import type { Theme } from '../themes'

const cache = new Map<string, string>()

/** Miniatura de um bairro inventado, pintada com as cores do mundo. */
export function worldPreview(t: Theme): string {
  const hit = cache.get(t.id)
  if (hit) return hit
  const S = 180, c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  const ink = (f: string | Texture): string | CanvasPattern => {
    if (typeof f === 'string') return f
    const p = document.createElement('canvas'), n = f.kind === 'noise' ? 4 : 2
    p.width = p.height = 16 * n
    const q = p.getContext('2d')!
    cells(f).forEach((color, i) => { q.fillStyle = color; q.fillRect((i % 16) * n, Math.floor(i / 16) * n, n, n) })
    return g.createPattern(p, 'repeat')!
  }
  const poly = (f: string | Texture, ...pts: number[]) => {
    g.fillStyle = ink(f); g.beginPath()
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
    g.fill()
  }
  const line = (color: string, w: number, ...pts: number[]) => {
    g.strokeStyle = color; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath()
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
    g.stroke()
  }
  poly(t.land, 0, 0, S, 0, S, S, 0, S)
  poly(t.water, 0, 0, 52, 0, 40, 60, 14, 104, 0, 112)
  poly(t.grass, 96, 118, 180, 100, 180, 180, 84, 180)
  poly(t.wood, 128, 146, 180, 134, 180, 180, 122, 180)
  const b = (i: number) => t.buildings[i % t.buildings.length]
  ;[[66, 12, 40, 32], [118, 8, 44, 34], [62, 62, 34, 28], [116, 58, 30, 28], [154, 54, 26, 30], [16, 126, 38, 36], [104, 128, 18, 18]].forEach(([x, y, w, h], i) => {
    poly(b(i), x, y, x + w, y, x + w, y + h, x, y + h)
    g.strokeStyle = t.buildingLine; g.lineWidth = 1; g.strokeRect(x, y, w, h)
  })
  const roads: [string, number, number[]][] = [
    [t.road.minor, 6, [56, 0, 60, 96, 0, 120]], [t.road.minor, 6, [110, 0, 106, 92]], [t.road.minor, 6, [58, 52, 180, 48]],
    [t.road.major, 11, [0, 176, 78, 104, 180, 94]],
  ]
  for (const [, w, p] of roads) line(t.road.casing, w + 3, ...p)
  for (const [color, w, p] of roads) line(color, w, ...p)
  if (t.route.dotted) g.setLineDash([0, 9])
  line(t.route.line, 5, 40, 139, 78, 104, 106, 101, 110, 50, 150, 49)
  cache.set(t.id, c.toDataURL())
  return cache.get(t.id)!
}

const FACES: Record<string, string[]> = {
  bia: ['...OOOOOO...', '..OOOOOOOO..', '.OOOOOOOOOO.', '.OOTTTTTTOO.', '.OTTTTTTTTO.', '.OTKTTTTKTO.', '.OTTTTTTTTO.', '.OTPTKKTPTO.', '.OOTTTTTTOO.', '..O.TTTT.O..', '..GGGGGGGG..', '.GGGGGGGGGG.'],
  capitao: ['...bbbbbb...', '..bbbWWbbb..', '.bbbbWWbbbb.', 'YYYYYYYYYYYY', '..TTTTTTTT..', '..TKKTTTKT..', '..TKKTTTTT..', '..WTTNNTTW..', '..WWWWWWWW..', '..WWWKKWWW..', '..bWWWWWWb..', '.bbbWWWWbbb.'],
  unidade: ['.....RR.....', '.....SS.....', '..SSSSSSSS..', '.SwwwwwwwwS.', '.SwCCwwCCwS.', 'sSwCWwwCWwSs', 'sSwCCwwCCwSs', '.SwwwwwwwwS.', '.SwsKsKsKwS.', '..SSSSSSSS..', '....ssss....', '..BBBBBBBB..'],
}
export const copilotFace = (id: string) => `<span class="face">${pixelSvg(FACES[id])}</span>`
