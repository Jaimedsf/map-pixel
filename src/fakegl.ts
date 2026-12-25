/**
 * Só para o autoteste: os Macs virtuais do GitHub derrubam o desenho 3D do iPhone simulado. Aqui o mapa
 * faz todas as contas (blocos, ruas, rótulos, câmera), mas os comandos de desenho não fazem nada.
 */
export function skipDrawing() {
  const values: Record<string, unknown> = {
    getShaderParameter: true, getProgramParameter: 0, checkFramebufferStatus: 36053, getError: 0, isContextLost: false,
    getExtension: null, getSupportedExtensions: [], getShaderInfoLog: '', getProgramInfoLog: '', getAttribLocation: 0,
    getContextAttributes: { alpha: true, stencil: true, depth: true }, getShaderPrecisionFormat: { precision: 23, rangeMin: 127, rangeMax: 127 },
  }
  const real = HTMLCanvasElement.prototype.getContext
  const made = new WeakMap<HTMLCanvasElement, unknown>()
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
    if (!kind.startsWith('webgl')) return (real as any).call(this, kind, ...rest)
    if (!made.has(this)) made.set(this, new Proxy({ canvas: this } as any, {
      get: (t, k: string) => {
        if (k in t) return t[k]
        if (k === 'drawingBufferWidth') return this.width
        if (k === 'drawingBufferHeight') return this.height
        const own = WebGL2RenderingContext as any
        if (typeof own[k] === 'number') return own[k]
        if (k === 'getProgramParameter') return (_: unknown, p: number) => (p === own.LINK_STATUS ? true : 0)
        if (k === 'getParameter') return (p: number) => (p === own.VERSION ? 'WebGL 2.0' : p === own.RENDERER || p === own.VENDOR ? 'teste' : p === own.VIEWPORT || p === own.SCISSOR_BOX ? [0, 0, this.width, this.height] : 4096)
        return (t[k] = () => (k in values ? values[k] : /^(create|getUniformLocation|fenceSync)/.test(k) ? {} : undefined))
      },
      set: (t, k, v) => { t[k] = v; return true },
    }))
    return made.get(this)
  } as any
}
