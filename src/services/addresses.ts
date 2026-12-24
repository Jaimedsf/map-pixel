import { distance, project, type LngLat } from '../nav/geo'

/**
 * Estima onde fica um número. O mapa traz casas e ruas separadas, e ligar pela rua mais próxima erra
 * com frequência (esquinas, prédios recuados). Serve para a lista; a posição certa vem de `findHouse`.
 */
const CELL = 0.0006, REACH = 45, CORNER = 6

interface House { n: number; at: LngLat }
interface Segment { street: string; a: LngLat; b: LngLat }
const cell = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`

export class AddressBook {
  private houses = new Map<string, House[]>()
  private segments = new Map<string, Segment[]>()
  private streets = new Map<string, Segment[]>()
  private owned = new Map<string, House[]>()

  addHouse(label: string, at: LngLat) {
    const n = /^\d{1,5}(?!\d)/.exec(label)
    if (!n) return
    push(this.houses, cell(...at), { n: Number(n[0]), at })
  }

  addStreet(street: string, line: LngLat[]) {
    for (let i = 1; i < line.length; i++) {
      const s = { street, a: line[i - 1], b: line[i] }
      push(this.streets, street, s)
      for (const c of cellsOf(s)) push(this.segments, c, s)
    }
  }

  /** Chame depois de acrescentar dados: as listas já montadas ficam velhas. */
  refresh() { this.owned.clear() }

  /** Casas de uma rua: as que não têm outra rua claramente mais perto. */
  private housesOf(street: string): House[] {
    const old = this.owned.get(street)
    if (old) return old
    const seen = new Set<House>(), out: House[] = []
    for (const s of this.streets.get(street) ?? []) for (const c of cellsOf(s)) for (const near of around(c)) for (const h of this.houses.get(near) ?? []) {
      if (seen.has(h)) continue
      seen.add(h)
      let mine = Infinity, other = Infinity
      for (const k of around(cell(...h.at))) for (const t of this.segments.get(k) ?? []) {
        const d = project(h.at, t.a, t.b).off
        if (t.street === street) mine = Math.min(mine, d); else other = Math.min(other, d)
      }
      if (mine <= REACH && mine <= other + CORNER) out.push(h)
    }
    this.owned.set(street, out)
    return out
  }

  /** O número pedido ou, se faltar no mapa, o vizinho mais próximo (de preferência do mesmo lado). */
  find(street: string, n: number, me: LngLat): { n: number; at: LngLat; exact: boolean } | null {
    let best: House | null = null, cost = Infinity
    for (const h of this.housesOf(street)) {
      const gap = Math.abs(h.n - n)
      if (gap > 60) continue
      const c = gap * 10 + (gap && h.n % 2 !== n % 2 ? 100 : 0) + distance(me, h.at) / 1e6
      if (c < cost) { cost = c; best = h }
    }
    return best && { n: best.n, at: best.at, exact: best.n === n }
  }
}

function push<T>(m: Map<string, T[]>, k: string, v: T) { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]) }

function cellsOf({ a, b }: Segment): Set<string> {
  const steps = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / (CELL / 2)) || 1
  const out = new Set<string>()
  for (let i = 0; i <= steps; i++) out.add(cell(a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps))
  return out
}

function* around(c: string) {
  const [x, y] = c.split(',').map(Number)
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) yield `${x + dx},${y + dy}`
}

/** "Rua X, 505" -> rua e número. Só vale quando sobra um nome de rua antes. */
export function splitNumber(text: string): { street: string; n: number } | null {
  const m = /^(.*\p{L}.*?)(?:\s*,\s*|\s+)(?:n[º°.]?\s*)?(\d{1,5})\s*(?:,.*)?$/u.exec(text.trim())
  return m && { street: m[1].replace(/[\s,]+n[º°.]?$/iu, ''), n: Number(m[2]) }
}
