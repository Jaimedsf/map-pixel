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

async function open(name, { world, gps = true, failing = false } = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], defaultBrowserType: undefined, locale: 'pt-BR', serviceWorkers: 'block', ...(gps && { geolocation: IRACEMA, permissions: ['geolocation'] }) })
  tabs[name] = ctx
  const page = await ctx.newPage()
  page.setDefaultTimeout(40000)
  // O navegador esconde o status quando a resposta vem sem CORS; pelo protocolo dá para ver.
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  cdp.on('Network.responseReceivedExtraInfo', (r) => { if (r.statusCode >= 400) console.log('status', name, r.statusCode, JSON.stringify(r.headers).slice(0, 400)) })
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !failing && gps) errors.push(`${name}: ${m.text()}`) })
  page.on('response', async (r) => { if (r.status() >= 400) console.log('resposta', name, r.status(), r.url().slice(0, 70), (await r.text().catch(() => '')).slice(0, 200)) })
  page.on('requestfailed', (r) => { if (!failing && !/ABORTED/.test(r.failure().errorText)) console.log('sem resposta', name, r.url().slice(0, 70), r.failure().errorText) })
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
    assert.deepEqual(await page.locator('.rates button').allInnerTexts(), ['1x', '2x', '4x', '6x', '10x'])
    await page.waitForTimeout(3000); await shot(page, 'velocidade-1x')
    const sheet = await page.locator('#sheet').boundingBox(), kmh = await page.locator('#kmh').boundingBox(), last = await page.locator('[data-r="10"]').boundingBox()
    assert.ok(kmh.y + kmh.height <= sheet.y, 'velocímetro coberto pelo painel')
    assert.ok(last.x + last.width <= sheet.x + sheet.width, 'botão 10x passa da borda')
    assert.ok((await page.locator('.stats').boundingBox()).width > 120, 'chegada, tempo e distância sumiram')
    await page.click('[data-r="10"]')
    assert.equal(await page.getAttribute('[data-r="10"]', 'aria-pressed'), 'true')
    await page.waitForTimeout(5000); await shot(page, 'velocidade-10x')
    assert.ok(parseInt(await page.innerText('#kmh')) <= 60)
    await page.getByText('Fase concluída!').waitFor({ timeout: 50000 })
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

const only = process.argv.slice(2)
const names = Object.keys(flows).filter((n) => !only.length || only.some((o) => n.startsWith(o)))
let failed = 0
// Dois por vez: o mapa é desenhado pela CPU e mais que isso falseia os tempos.
await Promise.all([0, 1].map(async () => {
  for (let n; (n = names.shift()); ) {
    try { await flows[n](); console.log('ok   ', n) } catch (e) { failed++; console.log('FALHA', n, '-', e.message.split('\n').slice(0, 3).join(' ')) }
    // Abas de mapa esquecidas acumulam conexões e derrubam os testes seguintes.
    await tabs[n.replace('mundo-', '')]?.close()
  }
}))
if (errors.length) console.log('Erros no console:\n' + [...new Set(errors)].join('\n'))
await browser.close()
await server?.close()
process.exit(failed || errors.length ? 1 : 0)
