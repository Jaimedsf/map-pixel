import type { LngLat } from '../nav/geo'

/**
 * Guarda no aparelho os blocos do mapa. O que está guardado aparece na hora, mesmo sem internet, e
 * é renovado por trás quando sai uma versão nova do mapa.
 *
 * Regras do OpenFreeMap para baixar áreas: cada download começa por uma ação da pessoa, com até
 * 3.000 blocos, 50 MB e 4 pedidos ao mesmo tempo.
 */
export const TILES = 'https://tiles.openfreemap.org/planet'
export const MAX_ZOOM = 14
export const MAX_TILES = 3000, MAX_BYTES = 48e6, PARALLEL = 4

export type Tile = [z: number, x: number, y: number]

export const tileOf = ([lon, lat]: LngLat, z = MAX_ZOOM): [number, number] => {
  const n = 2 ** z, r = (lat * Math.PI) / 180
  return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n)]
}

// ---------- armazenamento ----------
const NAME = 'mapa-v1'
// O armazenamento só aceita endereços https, e o app de iPhone usa um endereço próprio.
const HOME = __IOS__ ? 'https://map-pixel.vercel.app' : globalThis.location?.origin
const keyOf = (t: Tile) => `${HOME}/_mapa/${t.join('/')}`
let opened: Promise<Cache | null> | undefined
const open = () => (opened ??= 'caches' in globalThis ? caches.open(NAME).catch(() => null) : Promise.resolve(null))

/** Bloco sem nada desenhado (mar aberto) ou de versão já apagada no servidor. */
const EMPTY = 100

async function store(t: Tile, data: ArrayBuffer, version: string) {
  const c = await open()
  if (!c) return
  const put = () => c.put(keyOf(t), new Response(data, { headers: { 'x-versao': version } }))
  try { await put() } catch {
    // Sem espaço: saem os mais antigos (a lista vem na ordem em que foram guardados).
    const old = await c.keys().catch(() => [])
    await Promise.all(old.slice(0, Math.ceil(old.length / 5)).map((k) => c.delete(k)))
    await put().catch(() => {})
  }
}

// ---------- endereço da versão atual ----------
let template: { url: string; at: number } | null = null
let asking: Promise<string> | null = null
const HOURS_6 = 6 * 3600e3

async function address(): Promise<string> {
  if (template && Date.now() - template.at < HOURS_6) return template.url
  return (asking ??= (async () => {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 10000)
    try {
      const url = (await (await fetch(TILES, { signal: stop.signal })).json()).tiles[0] as string
      template = { url, at: Date.now() }
      try { localStorage.setItem('mp:mapa', url) } catch { /* modo privado */ }
      return url
    } catch (e) {
      const saved = template?.url ?? localStorage.getItem('mp:mapa')
      if (!saved) throw e
      return saved
    } finally { clearTimeout(timer); asking = null }
  })())
}
const versionOf = (url: string) => /planet\/([^/]+)/.exec(url)?.[1] ?? ''

// ---------- leitura ----------
const running = new Map<string, Promise<ArrayBuffer>>()

async function download(t: Tile, signal?: AbortSignal): Promise<ArrayBuffer> {
  const url = await address()
  const res = await fetch(url.replace('{z}', `${t[0]}`).replace('{x}', `${t[1]}`).replace('{y}', `${t[2]}`), { signal })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = await res.arrayBuffer()
  if (data.byteLength < EMPTY) {
    const old = await (await open())?.match(keyOf(t))
    const kept = await old?.arrayBuffer()
    if (kept && kept.byteLength >= EMPTY) return kept
  }
  void store(t, data.slice(0), versionOf(url))
  return data
}

/** Quem pede sem `signal` divide o mesmo pedido; o mapa pode cancelar o dele. */
function fetchTile(t: Tile, signal?: AbortSignal): Promise<ArrayBuffer> {
  const key = t.join('/'), same = running.get(key)
  if (same) return same.then((d) => d.slice(0))
  if (signal) return download(t, signal)
  const job = download(t).finally(() => running.delete(key))
  running.set(key, job)
  return job.then((d) => d.slice(0))
}

export async function tile(t: Tile, signal?: AbortSignal): Promise<ArrayBuffer> {
  const hit = await (await open())?.match(keyOf(t))
  if (!hit) return fetchTile(t, signal)
  if (template && navigator.onLine && hit.headers.get('x-versao') !== versionOf(template.url)) void fetchTile(t).catch(() => {})
  else if (!template && navigator.onLine) void address().catch(() => {})
  return hit.arrayBuffer()
}

// ---------- downloads ----------
/** Executa em até 4 filas. */
export async function pool<T>(list: T[], job: (item: T) => Promise<void>, size = PARALLEL): Promise<void> {
  let i = 0
  await Promise.all(Array.from({ length: Math.min(size, list.length) }, async () => { while (i < list.length) await job(list[i++]) }))
}

const ZOOMS = [6, 8, 9, 10, 11, 12, 13]

/** Blocos que a câmera mostra ao percorrer o caminho, na ordem da viagem, com folga na saída e no destino. */
export function tilesAlong(coords: LngLat[], max = MAX_TILES): Tile[] {
  const out = new Map<string, Tile>()
  const add = (z: number, x: number, y: number) => { const n = 2 ** z; if (x >= 0 && y >= 0 && x < n && y < n && out.size < max) out.set(`${z}/${x}/${y}`, [z, x, y]) }
  const near = (at: LngLat, z: number, r: number) => { const [x, y] = tileOf(at, z); for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) add(z, x + dx, y + dy) }
  // Pontos a cada ~500 m, inclusive no meio das retas longas.
  const points: LngLat[] = []
  coords.forEach((b, i) => {
    const a = coords[Math.max(0, i - 1)], steps = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / 0.0045))
    for (let k = 1; k <= steps; k++) {
      const p: LngLat = [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps], last = points[points.length - 1]
      if (!last || Math.max(Math.abs(p[0] - last[0]), Math.abs(p[1] - last[1])) > 0.004) points.push(p)
    }
  })
  const start = coords[0], end = coords[coords.length - 1]
  near(end, MAX_ZOOM, 2)
  near(start, MAX_ZOOM, 1)
  for (const p of points) {
    for (const z of ZOOMS) near(p, z, z < 12 ? 1 : 0)
    for (const dx of [-0.009, 0, 0.009]) for (const dy of [-0.009, 0, 0.009]) for (const z of [12, 13, MAX_ZOOM]) add(z, ...tileOf([p[0] + dx, p[1] + dy], z))
  }
  return [...out.values()]
}

/** Todos os blocos em volta de um ponto. */
export function tilesAround([lon, lat]: LngLat, km: number): Tile[] {
  const dy = km / 111.2, dx = dy / Math.cos((lat * Math.PI) / 180), out: Tile[] = []
  for (const z of [...ZOOMS, MAX_ZOOM]) {
    const [x0, y0] = tileOf([lon - dx, lat + dy], z), [x1, y1] = tileOf([lon + dx, lat - dy], z)
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([z, x, y])
  }
  return out.slice(0, MAX_TILES)
}

export interface Progress { done: number; total: number; complete: boolean; waiting: boolean }

/**
 * Guarda os blocos que faltam ou envelheceram. Se a internet cair, espera e continua de onde parou.
 * Devolve a função que interrompe.
 */
export function keep(tiles: Tile[], onProgress: (p: Progress) => void): () => void {
  let stopped = false, busy = false, bytes = 0, left = tiles
  const total = tiles.length
  const tell = (waiting: boolean) => { if (!stopped) onProgress({ done: total - left.length, total, complete: !left.length, waiting }) }
  const run = async () => {
    if (busy || stopped || !left.length) return
    busy = true
    try {
      const version = versionOf(await address()), c = await open()
      if (!c) { stop(); return }
      const failed: Tile[] = []
      let done = total - left.length
      await pool(left, async (t) => {
        if (stopped || failed.length > 8 || bytes > MAX_BYTES) { failed.push(t); return }
        const old = await c.match(keyOf(t))
        if (old?.headers.get('x-versao') !== version) {
          try { bytes += (await fetchTile(t)).byteLength } catch { failed.push(t); return }
        }
        if (++done % 5 === 0 && !stopped) onProgress({ done, total, complete: false, waiting: false })
      })
      left = failed
      // Teto do download atingido: o resto do caminho entra pelo uso normal do mapa.
      if (bytes > MAX_BYTES) { tell(false); stop(); return }
    } catch { /* sem internet: tenta de novo adiante */ } finally { busy = false }
    tell(left.length > 0)
    if (!left.length) stop()
  }
  const again = () => void run()
  const timer = setInterval(again, 20000)
  function stop() { stopped = true; clearInterval(timer); removeEventListener('online', again) }
  addEventListener('online', again)
  void run()
  return stop
}

/** Pede ao navegador para não apagar os mapas quando faltar espaço. */
export const persist = () => { void navigator.storage?.persist?.().catch(() => {}) }
export async function usage(): Promise<number> { return (await navigator.storage?.estimate?.().catch(() => null))?.usage ?? 0 }
export async function forget(): Promise<void> { opened = undefined; if ('caches' in globalThis) await caches.delete(NAME) }
