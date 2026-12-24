/** Texturas quadriculadas, geradas por código. Cada uma tem 16x16 células e se repete sem emenda. */
export type Texture =
  | { kind: 'noise'; colors: string[]; seed: number; blotch?: number }
  | { kind: 'brick' | 'plank'; colors: [base: string, light: string, dark: string]; seed: number }
  | { kind: 'hatch' | 'dots' | 'grid' | 'scan'; colors: [base: string, ink: string] }

const N = 16

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Cor de cada célula, linha por linha. */
export function cells(t: Texture): string[] {
  const out: string[] = []
  if (t.kind === 'noise') {
    const r = random(t.seed), b = t.blotch ?? 2, n = N / b
    const coarse = Array.from({ length: n * n }, r)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = coarse[Math.floor(y / b) * n + Math.floor(x / b)] * 0.65 + r() * 0.35
      out.push(t.colors[Math.min(t.colors.length - 1, Math.floor(v * t.colors.length))])
    }
    return out
  }
  if (t.kind === 'brick' || t.kind === 'plank') {
    const r = random(t.seed), [base, light, dark] = t.colors, brick = t.kind === 'brick'
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const row = Math.floor(y / 4), inRow = y % 4
      const joint = (x + (row % 2) * (brick ? 4 : 7)) % (brick ? 8 : N) === 0
      if (inRow === 3 || joint) out.push(dark)
      else if (inRow === 0) out.push(r() < 0.85 ? light : base)
      else out.push(r() < (brick ? 0.14 : 0.2) ? light : base)
    }
    return out
  }
  const [base, ink] = t.colors
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const on = t.kind === 'hatch' ? (x + y) % 8 === 0
      : t.kind === 'dots' ? (x % 8 === 2 && y % 8 === 2) || (x % 8 === 6 && y % 8 === 6)
      : t.kind === 'grid' ? x === 0 || y === 0
      : y % 4 === 0
    out.push(on ? ink : base)
  }
  return out
}

export function drawTexture(t: Texture, cell: number): ImageData {
  const c = document.createElement('canvas')
  c.width = c.height = N * cell
  const g = c.getContext('2d')!
  cells(t).forEach((color, i) => {
    g.fillStyle = color
    g.fillRect((i % N) * cell, Math.floor(i / N) * cell, cell, cell)
  })
  return g.getImageData(0, 0, c.width, c.height)
}
