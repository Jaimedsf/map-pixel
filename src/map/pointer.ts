import { pixelSvg, PIXEL_POINTER, SHIP_POINTER } from '../art/pixelIcons'
import type { Theme } from '../themes'

export function pointerSvg(t: Theme): string {
  const { shape, fill, stroke } = t.pointer
  if (shape === 'block') return pixelSvg(PIXEL_POINTER, stroke)
  if (shape === 'ship') return pixelSvg(SHIP_POINTER, stroke)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 1.8 20.5 21 12 16.6 3.500 21Z" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/></svg>`
}
