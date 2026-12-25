import { distance, project, type LngLat } from '../nav/geo'
import type { Route } from '../nav/route'

export interface Radar { at: LngLat; kmh: number | null }
export interface RadarOnRoute extends Radar { along: number }

/** Lista do Brasil inteiro, que vem junto com o app e fica no aparelho. Atualizada toda semana. */
let all: Promise<{ date: string; radars: Radar[] }> | undefined
const read = (url: string, init?: RequestInit) => fetch(url, init).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
/** O app de iPhone busca a lista da semana no site; sem internet, usa a que veio com ele. */
const latest = () => __IOS__ ? read('https://map-pixel.vercel.app/radares.json', { signal: AbortSignal.timeout(6000) }).catch(() => read('/radares.json')) : read('/radares.json')
export const loadRadars = () => (all ??= latest()
  .then((j) => ({ date: j.data as string, radars: (j.radares as [number, number, number][]).map(([x, y, k]) => ({ at: [x, y] as LngLat, kmh: k || null })) }))
  .catch((e) => { all = undefined; throw e }))

const REACH = 25
/** Radares sobre o caminho, na ordem da viagem. */
export function radarsAlong(route: Route, radars: Radar[]): RadarOnRoute[] {
  const { coords, cum } = route, pad = 0.0005
  // Agrupa a rota em trechos para comparar cada radar só com o que está por perto.
  const chunks: { from: number; to: number; w: number; s: number; e: number; n: number }[] = []
  for (let from = 0; from < coords.length - 1; from += 40) {
    const to = Math.min(coords.length - 1, from + 40), part = coords.slice(from, to + 1)
    const xs = part.map((c) => c[0]), ys = part.map((c) => c[1])
    chunks.push({ from, to, w: Math.min(...xs) - pad, e: Math.max(...xs) + pad, s: Math.min(...ys) - pad, n: Math.max(...ys) + pad })
  }
  const out: RadarOnRoute[] = []
  for (const r of radars) {
    let best = REACH, along = -1
    for (const c of chunks) {
      if (r.at[0] < c.w || r.at[0] > c.e || r.at[1] < c.s || r.at[1] > c.n) continue
      for (let i = c.from; i < c.to; i++) {
        const q = project(r.at, coords[i], coords[i + 1])
        if (q.off < best) { best = q.off; along = cum[i] + q.t * (cum[i + 1] - cum[i]) }
      }
    }
    if (along >= 0) out.push({ ...r, along })
  }
  out.sort((a, b) => a.along - b.along)
  // Um aparelho por faixa vira um aviso só.
  return out.filter((r, i) => !i || r.along - out[i - 1].along > 40 || distance(r.at, out[i - 1].at) > 60)
}

/** Limite que está sendo ultrapassado ao chegar no radar, ou nada. Sem limite no radar, vale o da via. */
export function speeding(r: Radar | null, road: number | null, kmh: number): number | null {
  const limit = r && (r.kmh ?? road)
  return limit && kmh > limit ? limit : null
}

/** Velocidade (m/s) do carro simulado: segue a via e, perto de um radar, passa um pouco do limite e depois freia. */
export function simulatedSpeed(road: number | null, next: RadarOnRoute | null, along: number): number {
  const cruise = Math.min(road ?? 58, 100), limit = next && (next.kmh ?? road)
  if (!next || !limit) return cruise / 3.6
  return (next.along - along > 140 ? limit + 12 : limit - 3) / 3.6
}

/**
 * Próximo radar que já merece aviso: mais cedo quanto maior a velocidade. O que já foi avisado (`current`)
 * continua até a pessoa passar por ele; senão, ao frear, o aviso ficaria piscando.
 */
export const radarAhead = (list: RadarOnRoute[], along: number, speed: number, current: RadarOnRoute | null = null) => {
  const next = list.find((r) => r.along > along)
  return next && (next === current || next.along - along <= Math.max(300, speed * 20)) ? next : null
}
