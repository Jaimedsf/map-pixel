// Percorre o app no navegador com os serviços reais. Requer `npm run build` e Playwright instalado.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { preview } from 'vite'
const { chromium, devices } = createRequire(import.meta.url)('playwright')

mkdirSync('e2e/shots', { recursive: true })
// APP_URL=https://... testa um endereço publicado em vez da versão local.
const live = process.env.APP_URL
const server = live ? null : await preview({ preview: { port: 4179, strictPort: true } })
const URL = `${live ?? 'http://localhost:4179'}/#teste`
const browser = await chromium.launch()
const IRACEMA = { latitude: -3.7215, longitude: -38.5135, accuracy: 8 }
const errors = []
const tabs = {}

async function open(name, { world, gps = true, failing = false, quiet = failing, sw = false } = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], defaultBrowserType: undefined, locale: 'pt-BR', serviceWorkers: sw ? 'allow' : 'block', ...(gps && { geolocation: IRACEMA, permissions: ['geolocation'] }) })
  tabs[name] = ctx
  const page = await ctx.newPage()
  page.setDefaultTimeout(40000)
  // O navegador esconde o status quando a resposta vem sem CORS; pelo protocolo dá para ver.
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  cdp.on('Network.responseReceivedExtraInfo', (r) => { if (r.statusCode >= 400) console.log('status', name, r.statusCode, JSON.stringify(r.headers).slice(0, 400)) })
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !quiet && gps) errors.push(`${name}: ${m.text()}`) })
  page.on('response', async (r) => { if (r.status() >= 400) console.log('resposta', name, r.status(), r.url().slice(0, 70), (await r.text().catch(() => '')).slice(0, 200)) })
  page.on('requestfailed', (r) => { if (!quiet && !/ABORTED/.test(r.failure().errorText)) console.log('sem resposta', name, r.url().slice(0, 70), r.failure().errorText) })
  await page.addInitScript(() => { delete AbortSignal.any }) // iOS anterior ao 17.4
  if (world) await page.addInitScript((w) => localStorage.setItem('mp:theme', w), world)
  if (failing) await page.route(/nominatim|valhalla/, (r) => r.abort())
  await page.goto(URL)
  return page
}
const settle = async (page) => {
  await page.waitForTimeout(1500)
  await page.waitForFunction(() => window.__map.loaded() && window.__map.areTilesLoaded() && window.__map.getLayer('land'), null, { timeout: 45000 }).catch(() => errors.push('mapa não terminou de carregar'))
  await page.waitForTimeout(600)
}
const shot = (page, n) => page.screenshot({ path: `e2e/shots/${n}.png` })

const flows = {
  ...Object.fromEntries(['pixel', 'quadrinhos', 'devastada', 'velocidade', 'arcade', 'cyber'].map((w) => [`mundo-${w}`, async () => {
    const page = await open(w, { world: w }); await settle(page); await shot(page, `mundo-${w}`)
  }])),
  async viagem() {
    const page = await open('viagem')
    await settle(page)
    await page.click('#q'); await page.keyboard.type('padaria')
    await page.locator('.row[data-i] .km').first().waitFor()
    assert.match(await page.locator('.km').first().innerText(), /\d (m|km)$/)
    // O teclado do iPhone cobre cerca de 45% da tela: o botão Buscar tem de ficar acima disso.
    await page.evaluate(() => document.documentElement.style.setProperty('--vv', '360px'))
    const area = await page.locator('#b-find').boundingBox()
    assert.ok(area.y + area.height <= 361, `Buscar fica sob o teclado: ${area.y}`)
    await shot(page, 'busca-digitando')
    await page.press('#q', 'Enter')
    await page.locator('.row[data-i]').first().waitFor()
    for (const t of await page.locator('.row[data-i]').allInnerTexts()) assert.doesNotMatch(t, /Índia/)
    await shot(page, 'busca-padaria')
    await page.fill('#q', 'r. barao de studart 505'); await page.press('#q', 'Enter')
    await page.locator('.row[data-i]').first().waitFor()
    assert.match(await page.locator('.row[data-i]').first().innerText(), /Fortaleza/)
    await page.fill('#q', 'Theatro José de Alencar'); await page.click('#b-find')
    await page.locator('.row[data-i], #results .note:not(:text("Procurando"))').first().waitFor()
    assert.ok(await page.locator('.row[data-i]').count(), await page.innerText('#results'))
    await shot(page, 'busca')
    await page.locator('.row[data-i]').first().click()
    await page.click('#b-route')
    await page.locator('#b-go').waitFor()
    await settle(page); await shot(page, 'rota')
    await page.click('#b-sim')
    await page.waitForTimeout(14000)
    assert.match(await page.innerText('#turn'), /\d+ m|km/)
    assert.match(await page.innerText('#kmh'), /\d+/)
    await shot(page, 'navegando')
    await page.click('#b-worlds'); await page.waitForTimeout(6000)
    assert.ok(await page.evaluate(() => window.__map.getSource('rota') && window.__map.getPitch() > 40))
    await shot(page, 'navegando-outro-mundo')
    await page.click('#b-end')
    assert.equal(await page.getAttribute('#sheet', 'data-kind'), 'home')
  },
  async paineis() {
    const page = await open('paineis')
    await settle(page)
    await page.click('#b-worlds'); await shot(page, 'mundos')
    await page.click('[data-w=quadrinhos]'); await page.click('#b-x')
    assert.equal(await page.evaluate(() => localStorage.getItem('mp:theme')), 'quadrinhos')
    await page.click('#b-set'); await page.click('[data-c=capitao]'); await shot(page, 'copilotos')
  },
  async personagem() {
    const page = await open('personagem', { world: 'pixel' })
    await settle(page)
    await page.locator('.pointer').click()
    const before = await page.locator('.pointer').innerHTML()
    await page.click('[data-p=tricolor]')
    assert.notEqual(await page.locator('.pointer').innerHTML(), before)
    await page.waitForTimeout(300); await shot(page, 'personagens')
    await page.reload(); await settle(page)
    assert.equal(await page.evaluate(() => localStorage.getItem('mp:pointer:pixel')), 'tricolor')
    await page.click('#b-worlds'); await page.click('[data-w=velocidade]'); await page.click('#b-x')
    await page.waitForTimeout(2500); await page.locator('.pointer').click()
    assert.equal(await page.locator('[data-p=racer]').count(), 1)
    await page.click('[data-p=racer]'); await shot(page, 'personagens-velocidade')
  },
  async sugestoes() {
    const page = await open('sugestoes')
    await settle(page)
    await page.click('#q'); await page.keyboard.type('barao de stud')
    await page.locator('.row[data-i]', { hasText: 'Studart' }).first().waitFor()
    await shot(page, 'sugestoes')
    await page.fill('#q', 'barao de studart 505')
    await page.locator('.row[data-i]', { hasText: 'Studart, 505' }).first().waitFor()
    assert.match(await page.locator('.row[data-i]').first().innerText(), /Studart, 505\s+Endereço/)
    await shot(page, 'sugestoes-numero')
    await page.locator('.row[data-i]').first().click()
    await page.getByText('Palácio da Abolição').first().waitFor()
    await shot(page, 'endereco')
    await page.click('#b-route'); await page.locator('#b-go').waitFor()
  },
  async velocidade() {
    const page = await open('velocidade')
    await settle(page)
    await page.evaluate(() => window.__map.fire('contextmenu', { lngLat: { toArray: () => [-38.5270, -3.7275] }, point: { x: 1, y: 1 } }))
    await page.click('#b-route'); await page.click('#b-sim')
    assert.deepEqual(await page.locator('.rates button').allInnerTexts(), ['1x', '4x', '8x', '16x'])
    await page.waitForTimeout(3000); await shot(page, 'velocidade-1x')
    const sheet = await page.locator('#sheet').boundingBox(), kmh = await page.locator('#kmh').boundingBox(), last = await page.locator('[data-r="16"]').boundingBox()
    assert.ok(kmh.y + kmh.height <= sheet.y, 'velocímetro coberto pelo painel')
    assert.ok(last.x + last.width <= sheet.x + sheet.width, 'botão 16x passa da borda')
    assert.ok((await page.locator('.stats').boundingBox()).width > 120, 'chegada, tempo e distância sumiram')
    await page.click('[data-r="16"]')
    assert.equal(await page.getAttribute('[data-r="16"]', 'aria-pressed'), 'true')
    await page.waitForTimeout(5000); await shot(page, 'velocidade-16x')
    assert.ok(parseInt(await page.innerText('#kmh')) <= 60)
    await page.getByText('Fase concluída!').waitFor({ timeout: 50000 })
  },
  async gpsReal() {
    const page = await open('gpsReal')
    // Um celular que anda: posição, velocidade e sentido sob controle do teste.
    await page.addInitScript(() => {
      let cb
      window.__gps = (lon, lat, more = {}) => cb({ coords: { longitude: lon, latitude: lat, accuracy: 6, speed: 11, heading: null, ...more } })
      Object.defineProperty(navigator, 'geolocation', { value: { watchPosition: (f) => { cb = f; setTimeout(() => window.__gps(-38.5135, -3.7215, { speed: 0 }), 50); return 1 }, clearWatch() {} } })
    })
    await page.reload(); await settle(page)
    let shape
    page.on('response', async (r) => { if (r.url().endsWith('/route')) { const j = await r.json().catch(() => null); if (j) shape = decode(j.trip.legs[0].shape) } })
    await page.evaluate(() => window.__map.fire('contextmenu', { lngLat: { toArray: () => [-38.5270, -3.7275] }, point: { x: 1, y: 1 } }))
    await page.click('#b-route'); await page.click('#b-go')
    assert.equal(await page.locator('.rates').count(), 0, 'botões de velocidade fora da simulação')
    const dist = async () => { const [n, u] = (await page.innerText('#n-dist')).replace(',', '.').split(' '); return n * (u === 'km' ? 1000 : 1) }
    const first = shape, before = await dist()
    for (const [lon, lat] of first.slice(0, 25)) { await page.evaluate(([a, b]) => window.__gps(a, b), [lon, lat]); await page.waitForTimeout(80) }
    const after = await dist()
    assert.ok(after < before, `distância não caiu: ${before} -> ${after}`)
    await page.evaluate(([a, b]) => window.__gps(a + 0.02, b + 0.02, { accuracy: 1800 }), first[24])
    assert.equal(await dist(), after, 'leitura de antena mexeu na rota')
    // Desvio de uns 400 m para o lado: precisa pedir rota nova e continuar.
    for (let i = 0; i < 4; i++) { await page.evaluate(([a, b, i]) => window.__gps(a + 0.0001 * i, b - 0.004), [...first[24], i]); await page.waitForTimeout(150) }
    for (let i = 0; i < 50 && shape === first; i++) await page.waitForTimeout(200)
    assert.notEqual(shape, first, 'não recalculou')
    await page.waitForTimeout(500)
    await page.evaluate(([a, b]) => window.__gps(a, b), shape[1]); await page.waitForTimeout(500)
    assert.doesNotMatch(await page.innerText('#turn'), /Recalculando/)
    await page.locator('#turn.lost').waitFor({ timeout: 16000 })
    await page.evaluate(([a, b]) => window.__gps(a, b), shape[2])
    assert.equal(await page.locator('#turn.lost').count(), 0)
    for (const [lon, lat] of shape.slice(-6)) { await page.evaluate(([a, b]) => window.__gps(a, b), [lon, lat]); await page.evaluate(([a, b]) => { if (!document.querySelector('.done')) window.__gps(a, b) }, [lon, lat]) }
    await page.getByText('Fase concluída!').waitFor({ timeout: 3000 })
  },
  async offline() {
    const page = await open('offline', { quiet: true })
    await settle(page)
    let shape
    page.on('response', async (r) => { if (r.url().endsWith('/route') && r.ok()) { const j = await r.json().catch(() => null); if (j) shape = decode(j.trip.legs[0].shape) } })
    const drop = () => page.evaluate(() => window.__map.fire('contextmenu', { lngLat: { toArray: () => [-38.5270, -3.7275] }, point: { x: 1, y: 1 } }))
    await drop(); await page.click('#b-route'); await page.locator('#b-go').waitFor()
    const spot = shape[Math.floor(shape.length / 3)]
    await page.route('**/radares.json', (r) => r.fulfill({ json: { data: '2026-12-21', radares: [[...spot, 50], [-46.6, -23.5, 40]] } }))
    await page.reload(); await settle(page)
    await drop(); await page.click('#b-route')
    await page.getByText('Mapa do caminho salvo.').waitFor({ timeout: 30000 })
    assert.match(await page.innerText('#t-radar'), /1 radar no caminho/)
    await shot(page, 'caminho-salvo')
    // Sem internet: mapa, rota, radar e nova consulta da mesma rota continuam funcionando.
    await page.context().setOffline(true)
    await page.click('#b-sim'); await page.click('[data-r="4"]')
    await page.locator('#radar:not([hidden])').waitFor({ timeout: 40000 })
    await page.waitForTimeout(700); await shot(page, 'radar')
    const plate = await page.locator('#radar').boundingBox(), kmh = await page.locator('#kmh').boundingBox()
    assert.ok(plate.y + plate.height <= kmh.y, 'radar cobre o velocímetro')
    assert.ok(await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['road-minor', 'road-major'] }).length) > 3, 'mapa vazio sem internet')
    await page.click('#b-end'); await drop(); await page.click('#b-route')
    await page.getByText('usando a rota salva').waitFor()
    await page.click('#b-go'); await page.locator('#n-dist:not(:empty)').waitFor()
    // O app fechou no meio da viagem: ao reabrir, oferece continuar.
    await page.context().setOffline(false)
    await page.reload(); await page.getByText('Continuar a viagem?').waitFor()
    await page.click('#b-resume'); await page.locator('#b-go').waitFor()
  },
  async beberibe() {
    const page = await open('beberibe', { quiet: true })
    await settle(page)
    await page.evaluate(() => window.__map.fire('contextmenu', { lngLat: { toArray: () => [-38.1306, -4.1797] }, point: { x: 1, y: 1 } }))
    await page.click('#b-route')
    await page.getByText('Mapa do caminho salvo.').waitFor({ timeout: 60000 })
    const found = parseInt(/(\d+) radares/.exec(await page.innerText('#t-radar'))?.[1])
    assert.ok(found > 10, `radares: ${found}`)
    console.log('     ', await page.innerText('#trip'))
    await shot(page, 'beberibe')
    // Chegando lá sem internet, a cidade aparece.
    await page.context().setOffline(true)
    await page.evaluate(() => window.__map.jumpTo({ center: [-38.1306, -4.1797], zoom: 16 })); await settle(page)
    assert.ok(await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['road-minor', 'road-major'] }).length) > 5)
  },
  async reabrirSemRede() {
    const page = await open('reabrirSemRede', { quiet: true, sw: true })
    await settle(page)
    await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(1500)
    await page.click('#b-set'); await page.click('#b-area')
    await page.getByText(/Região salva\. .*MB/).waitFor({ timeout: 60000 })
    console.log('     ', await page.innerText('#s-use'))
    await page.locator('#b-area').scrollIntoViewIfNeeded(); await shot(page, 'mapa-sem-internet')
    await page.context().setOffline(true)
    await page.reload(); await settle(page)
    // Outro bairro, nunca aberto antes.
    await page.evaluate(() => window.__map.jumpTo({ center: [-38.4870, -3.7900], zoom: 16 })); await settle(page)
    assert.ok(await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['building'] }).length) > 20)
    await page.click('#q'); await page.keyboard.type('beira mar'); await page.locator('.row[data-i]').first().waitFor()
  },
  async reduza() {
    const page = await open('reduza')
    await page.addInitScript(() => {
      let cb
      window.__gps = (lon, lat, speed) => cb({ coords: { longitude: lon, latitude: lat, accuracy: 6, speed, heading: null } })
      Object.defineProperty(navigator, 'geolocation', { value: { watchPosition: (f) => { cb = f; setTimeout(() => window.__gps(-38.5135, -3.7215, 0), 50); return 1 }, clearWatch() {} } })
    })
    // Um radar de teste em qualquer ponto da rota: a lista é trocada assim que a rota chega.
    let shape
    await page.route('**/radares.json', async (r) => { for (let i = 0; i < 300 && !shape; i++) await new Promise((k) => setTimeout(k, 100)); await r.fulfill({ json: { data: '2026-12-21', radares: [[...shape[12], 50]] } }) })
    page.on('response', async (r) => { if (r.url().endsWith('/route')) { const j = await r.json().catch(() => null); if (j) shape = decode(j.trip.legs[0].shape) } })
    await page.reload(); await settle(page)
    await page.evaluate(() => window.__map.fire('contextmenu', { lngLat: { toArray: () => [-38.5270, -3.7275] }, point: { x: 1, y: 1 } }))
    await page.click('#b-route'); await page.getByText('1 radar no caminho').waitFor()
    await page.click('#b-go'); await page.waitForTimeout(1200)
    const drive = (i, kmh) => page.evaluate(([a, b, s]) => window.__gps(a, b, s), [...shape[i], kmh / 3.6])
    const red = page.locator('#slow')
    await drive(8, 50); assert.ok(await page.locator('#radar').isVisible(), 'radar não avisado'); assert.ok(!await red.isVisible(), 'alerta no limite exato')
    await drive(9, 72); assert.match(await red.innerText(), /Reduza! Fotossensor em \d+ m\s+72\s+km\/h\s+50/)
    await page.waitForTimeout(1500); await shot(page, 'reduza')
    const box = (s) => page.locator(s).boundingBox(), mine = await box('#slow'), hero = await box('.pointer')
    for (const b of await Promise.all(['#speed', '#tools', '#sheet'].map(box))) assert.ok(mine.x + mine.width <= b.x || b.x + b.width <= mine.x || mine.y + mine.height <= b.y, 'aviso cobre outro item')
    assert.ok(mine.y >= hero.y + hero.height * 0.6, 'aviso cobre o personagem')
    await drive(10, 48); assert.ok(!await red.isVisible(), 'não sumiu ao baixar'); assert.ok(await page.locator('#radar').isVisible())
    await drive(10, 66); assert.ok(await red.isVisible())
    await drive(14, 66); assert.ok(!await red.isVisible(), 'não sumiu depois do radar')
    await drive(9, 72); await page.click('#b-end'); assert.ok(!await red.isVisible())
  },
  async checkup() {
    const page = await open('checkup')
    await settle(page)
    await page.evaluate(() => window.__map.fire('contextmenu', { lngLat: { toArray: () => [-38.5270, -3.7275] }, point: { x: 1, y: 1 } }))
    await page.locator('h2:not(:text("Ponto no mapa"))').first().waitFor()
    const name = await page.innerText('#sheet h2')
    await page.click('#b-route'); await page.click('#b-sim')
    // Sair logo depois de iniciar: a câmera não pode continuar presa à viagem.
    await page.waitForTimeout(300); await page.click('#b-end'); await page.waitForTimeout(2500)
    assert.equal(Math.round(await page.evaluate(() => window.__map.getPitch())), 0)
    const free = await page.evaluate(async () => { const m = window.__map; m.jumpTo({ center: [-38.50, -3.74] }); await new Promise((r) => setTimeout(r, 1500)); return m.getCenter().lng })
    assert.ok(Math.abs(free + 38.50) < 0.001, 'câmera presa')
    // Últimos destinos aparecem ao tocar na busca e podem ser apagados.
    await page.click('#q')
    await page.locator('.row[data-i]', { hasText: name }).waitFor()
    await shot(page, 'recentes')
    await page.click('#b-forget')
    assert.equal(await page.locator('.row[data-i]').count(), 0)
  },
  async semGps() {
    const page = await open('semGps', { gps: false })
    await settle(page)
    assert.match(await page.innerText('#toast'), /Localização bloqueada/)
    await page.evaluate(() => window.__map.fire('contextmenu', { lngLat: { toArray: () => [-38.5270, -3.7275] }, point: { x: 1, y: 1 } }))
    await page.click('#b-route')
    await page.locator('#b-sim').waitFor()
    assert.equal(await page.locator('#b-go').count(), 0)
    await shot(page, 'sem-gps')
  },
  async foraDoAr() {
    const page = await open('foraDoAr', { failing: true })
    await settle(page)
    await page.fill('#q', 'Meireles'); await page.press('#q', 'Enter')
    await page.getByText('Motivo:').first().waitFor()
    await page.evaluate(() => window.__map.fire('contextmenu', { lngLat: { toArray: () => [-38.5270, -3.7275] }, point: { x: 1, y: 1 } }))
    await page.click('#b-route')
    await page.getByText('Não consegui traçar a rota').waitFor()
    assert.ok(await page.locator('#b-route').isEnabled())
  },
}

function decode(s) {
  const out = []
  for (let i = 0, lat = 0, lon = 0; i < s.length; ) {
    const d = [0, 0]
    for (const k of [0, 1]) { let b, n = 0, sh = 0; do { b = s.charCodeAt(i++) - 63; n |= (b & 31) << sh; sh += 5 } while (b >= 32); d[k] = n & 1 ? ~(n >> 1) : n >> 1 }
    lat += d[0]; lon += d[1]; out.push([lon / 1e6, lat / 1e6])
  }
  return out
}

const only = process.argv.slice(2)
const names = Object.keys(flows).filter((n) => !only.length || only.some((o) => n.startsWith(o)))
let failed = 0
// Dois por vez: o mapa é desenhado pela CPU e mais que isso falseia os tempos.
await Promise.all([0, 1].map(async () => {
  for (let n; (n = names.shift()); ) {
    try { await flows[n](); console.log('ok   ', n) } catch (e) { console.log(e.stack.split('\n').filter((l) => l.includes('run.mjs')).slice(0, 2).join(' ')); await tabs[n.replace('mundo-', '')]?.pages()[0]?.screenshot({ path: 'e2e/shots/falha.png' }).catch(() => {}); failed++; console.log('FALHA', n, '-', e.message.split('\n').slice(0, 3).join(' ')) }
    // Abas de mapa esquecidas acumulam conexões e derrubam os testes seguintes.
    await tabs[n.replace('mundo-', '')]?.close()
  }
}))
if (errors.length) console.log('Erros no console:\n' + [...new Set(errors)].join('\n'))
await browser.close()
await server?.close()
process.exit(failed || errors.length ? 1 : 0)
