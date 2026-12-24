import type { IconKey } from './pixelIcons'
import food from '@mapbox/maki/icons/restaurant.svg?raw'
import cafe from '@mapbox/maki/icons/cafe.svg?raw'
import bar from '@mapbox/maki/icons/bar.svg?raw'
import bed from '@mapbox/maki/icons/lodging.svg?raw'
import bag from '@mapbox/maki/icons/shop.svg?raw'
import cart from '@mapbox/maki/icons/grocery.svg?raw'
import tree from '@mapbox/maki/icons/park.svg?raw'
import museum from '@mapbox/maki/icons/museum.svg?raw'
import theatre from '@mapbox/maki/icons/theatre.svg?raw'
import hospital from '@mapbox/maki/icons/hospital.svg?raw'
import pharmacy from '@mapbox/maki/icons/pharmacy.svg?raw'
import school from '@mapbox/maki/icons/school.svg?raw'
import fuel from '@mapbox/maki/icons/fuel.svg?raw'
import bus from '@mapbox/maki/icons/bus.svg?raw'
import train from '@mapbox/maki/icons/rail.svg?raw'
import bank from '@mapbox/maki/icons/bank.svg?raw'
import church from '@mapbox/maki/icons/place-of-worship.svg?raw'
import star from '@mapbox/maki/icons/star.svg?raw'
import ball from '@mapbox/maki/icons/soccer.svg?raw'
import pin from '@mapbox/maki/icons/marker.svg?raw'

const RAW: Record<IconKey, string> = {
  food, cafe, bar, bed, bag, cart, tree, museum, theatre, hospital, pharmacy, school, fuel, bus, train, bank, church, star, ball, pin,
}

export type BadgeShape = 'circle' | 'diamond' | 'square' | 'bare'
export interface Badge { shape: BadgeShape; bg: string | Partial<Record<IconKey, string>>; fallback?: string; fg: string; ring: string }

const paths = (svg: string) => [...svg.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1].replace(/&#x[\dA-Fa-f]+;/g, ' '))
const bgOf = (b: Badge, key: IconKey) => (typeof b.bg === 'string' ? b.bg : b.bg[key] ?? b.fallback ?? '#888')

/** Ícone de um lugar dentro de um selo. `scale` = pixels por ponto. */
export function drawBadge(key: IconKey, b: Badge, scale: number): ImageData {
  const size = b.shape === 'bare' ? 18 : 24
  const c = document.createElement('canvas')
  c.width = c.height = size * scale
  const g = c.getContext('2d')!
  g.scale(scale, scale)
  const mid = size / 2
  if (b.shape !== 'bare') {
    g.beginPath()
    if (b.shape === 'circle') g.arc(mid, mid, 10.5, 0, 7)
    else if (b.shape === 'square') g.roundRect(2, 2, 20, 20, 4)
    else { g.moveTo(mid, 0.8); g.lineTo(size - 0.8, mid); g.lineTo(mid, size - 0.8); g.lineTo(0.8, mid); g.closePath() }
    g.fillStyle = bgOf(b, key); g.fill()
    g.lineWidth = 1.6; g.strokeStyle = b.ring; g.stroke()
  }
  const inner = b.shape === 'bare' ? 16 : b.shape === 'diamond' ? 10 : 13
  g.translate(mid - inner / 2, mid - inner / 2)
  g.scale(inner / 15, inner / 15)
  g.fillStyle = b.fg
  for (const d of paths(RAW[key])) g.fill(new Path2D(d))
  return g.getImageData(0, 0, c.width, c.height)
}

export function badgeSvg(key: IconKey, b: Badge): string {
  const bg = bgOf(b, key), ring = `fill="${bg}" stroke="${b.ring}" stroke-width="1.6"`
  const shape = { circle: `<circle cx="12" cy="12" r="10.5" ${ring}/>`, square: `<rect x="2" y="2" width="20" height="20" rx="4" ${ring}/>`,
    diamond: `<path d="M12 .8 23.2 12 12 23.2 .8 12Z" ${ring}/>`, bare: '' }[b.shape]
  const inner = b.shape === 'bare' ? 18 : b.shape === 'diamond' ? 10 : 13, o = 12 - inner / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${shape}<g fill="${b.fg}" transform="translate(${o} ${o}) scale(${inner / 15})">${paths(RAW[key]).map((d) => `<path d="${d}"/>`).join('')}</g></svg>`
}
