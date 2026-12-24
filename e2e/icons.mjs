// Gera os ícones do aplicativo em public/. Rode depois de mudar o desenho.
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const b = await chromium.launch()
const px = ['................', '................', '.....RRRRRR.....', '....RRRRRRRR....', '...RRRWWWWRRR...', '...RRRWWWWRRR...', '...RRRWWWWRRR...', '...RRRWWWWRRR...', '....RRRRRRRR....', '....RRRRRRRr....', '.....RRRRRr.....', '......RRRr......', '......RRRr......', '.......Rr.......', '................', '................']
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } })
  await p.setContent('<canvas></canvas><style>*{margin:0;display:block}</style>')
  await p.evaluate(([px, size]) => {
    const c = document.querySelector('canvas'), g = c.getContext('2d'); c.width = c.height = 512; c.style.width = c.style.height = size + 'px'
    const u = 32, green = ['#5d9138', '#669c3f', '#6fa646', '#79b04e'], blue = ['#424fc6', '#4a59d2', '#5565dc']
    const on = (x, y) => (px[y]?.[x] ?? '.') !== '.'
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const r = ((x * 73 + y * 151 + x * y * 31) % 97) / 97, road = Math.abs(x + y - 17) < 2
      g.fillStyle = road ? '#d5d4d0' : x + y < 9 ? blue[Math.floor(r * 3)] : green[Math.floor(r * 4)]
      if (on(x, y)) g.fillStyle = { R: '#e8413c', r: '#a8242f', W: '#fff' }[px[y][x]]
      else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) g.fillStyle = '#1b1722'
      g.fillRect(x * u, y * u, u, u)
    }
  }, [px, size])
  await p.screenshot({ path: `public/${name}.png` })
}
await b.close()
