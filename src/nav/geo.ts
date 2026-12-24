export type LngLat = [number, number]

const R = 6371008.8
const rad = Math.PI / 180

/** Distância em metros (haversine). */
export function distance(a: LngLat, b: LngLat): number {
  const s = Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)))
}

/** Direção de a para b, em graus a partir do norte (0 a 360). */
export function bearing(a: LngLat, b: LngLat): number {
  const d = (b[0] - a[0]) * rad, la = a[1] * rad, lb = b[1] * rad
  const y = Math.sin(d) * Math.cos(lb)
  const x = Math.cos(la) * Math.sin(lb) - Math.sin(la) * Math.cos(lb) * Math.cos(d)
  return (Math.atan2(y, x) / rad + 360) % 360
}

export const lerp = (a: LngLat, b: LngLat, t: number): LngLat => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

/** Menor giro, com sinal, de um ângulo para outro. */
export const turn = (from: number, to: number) => ((to - from + 540) % 360) - 180

/** Projeta p no segmento a-b: fração percorrida e distância em metros. */
export function project(p: LngLat, a: LngLat, b: LngLat): { t: number; off: number; at: LngLat } {
  const k = Math.cos(p[1] * rad)
  const bx = (b[0] - a[0]) * k, by = b[1] - a[1]
  const px = (p[0] - a[0]) * k, py = p[1] - a[1]
  const len = bx * bx + by * by
  const t = len ? Math.max(0, Math.min(1, (px * bx + py * by) / len)) : 0
  const at = lerp(a, b, t)
  return { t, at, off: distance(p, at) }
}

export function decodePolyline6(s: string): LngLat[] {
  const out: LngLat[] = []
  let i = 0, lat = 0, lng = 0
  const read = () => {
    let shift = 0, n = 0, c: number
    do { c = s.charCodeAt(i++) - 63; n |= (c & 31) << shift; shift += 5 } while (c >= 32)
    return n & 1 ? ~(n >> 1) : n >> 1
  }
  while (i < s.length) { lat += read(); lng += read(); out.push([lng / 1e6, lat / 1e6]) }
  return out
}
