import type { Kind } from '../nav/route'

const svg = (d: string, w = 2.2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`

export const UI = {
  search: svg('<circle cx="10.5" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>'),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>'),
  gear: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  layers: svg('<path d="m12 3 9 5-9 5-9-5zM3.500 12.500 12 17l8.500-4.500M3.500 16.500 12 21l8.500-4.500"/>'),
  locate: svg('<path d="M20.500 3.500 3.500 10.500l7.500 2.500 2.500 7.500z"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  sound: svg('<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500zM15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'),
  mute: svg('<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>'),
}

const head = (x: number, y: number, deg: number) => `<path d="M-4 4 0 0l4 4" transform="translate(${x} ${y}) rotate(${deg})"/>`
const right: Partial<Record<Kind, string>> = {
  right: '<path d="M7 21v-8a4 4 0 0 1 4-4h9"/>' + head(20, 9, 90),
  'slight-right': '<path d="M9 21v-8l7-8"/>' + head(16.5, 4.5, 40),
  'sharp-right': '<path d="M7 21V5l9 9"/>' + head(16.5, 14.5, 135),
}
const mirror = (d: string) => `<g transform="matrix(-1 0 0 1 24 0)">${d}</g>`
const straight = '<path d="M12 21V4"/>' + head(12, 3.5, 0)
const TURNS: Record<Kind, string> = {
  start: straight, straight, right: right.right!, 'slight-right': right['slight-right']!, 'sharp-right': right['sharp-right']!,
  left: mirror(right.right!), 'slight-left': mirror(right['slight-right']!), 'sharp-left': mirror(right['sharp-right']!),
  uturn: '<path d="M17 21V9A5 5 0 0 0 7 9v8"/>' + head(7, 18, 180),
  merge: '<path d="M6 21c0-6 6-6 6-11V4M18 21c0-3-1.500-5-3.500-6.500"/>' + head(12, 3.5, 0),
  roundabout: '<circle cx="12" cy="10" r="4.500"/><path d="M12 21v-6.500M15.500 7 20 3"/>' + head(20.5, 2.500, 48),
  'roundabout-exit': straight,
  ferry: '<path d="M4 14h16l-2.500 5h-11zM7 14V9h10v5M12 9V4"/>',
  arrive: '<path d="M6 21V4h12l-3 4.500 3 4.500H6"/>',
}
export const turnIcon = (k: Kind) => svg(TURNS[k], 2.6)
