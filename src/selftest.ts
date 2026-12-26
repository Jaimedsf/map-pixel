/** Roda só no simulador do GitHub: percorre o app sozinho e escreve o resultado no registro. */
import { car } from './services/car'
import { Device } from './services/native'
import { decodePolyline6 } from './nav/geo'

const say = (k: string, v: unknown) => console.log(`AUTOTESTE ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const text = (s: string) => document.querySelector<HTMLElement>(s)?.innerText.replace(/\s+/g, ' ').trim() ?? ''
async function until(name: string, ok: () => unknown, ms = 45000) {
  const start = performance.now()
  while (!ok()) { if (performance.now() - start > ms) throw new Error(`demorou demais: ${name}`); await wait(200) }
  say(name, `ok em ${Math.round(performance.now() - start)} ms`)
}
const step = async (name: string, fn: () => unknown) => { try { say(name, (await fn()) ?? 'ok') } catch (e) { say(`FALHA ${name}`, String(e)) } }
const map = () => (window as any).__map

window.addEventListener('error', (e) => say('FALHA erro na página', e.message))
window.addEventListener('unhandledrejection', (e) => say('FALHA promessa', String(e.reason)))

// Mostra o trajeto calculado, para o simulador andar por ele.
const plain = window.fetch.bind(window)
window.fetch = async (...a) => {
  const r = await plain(...a)
  if (String(a[0]).endsWith('/route')) void r.clone().json().then((j) => {
    const all = decodePolyline6(j.trip.legs[0].shape), every = Math.ceil(all.length / 90)
    say('TRAJETO', all.filter((_, i) => i % every === 0 || i === all.length - 1).map(([lon, lat]) => `${lat.toFixed(6)},${lon.toFixed(6)}`).join(' '))
  }).catch(() => {})
  return r
}

let fixes = 0, hidden = 0, speed = 0
void Device.addListener('location', (p) => { fixes++; speed = p.speed ?? 0; if (document.visibilityState === 'hidden') hidden++ })

void (async () => {
  say('endereço', location.origin)
  await step('armazenamento', async () => {
    const c = await caches.open('teste'), k = 'https://map-pixel.vercel.app/_teste'
    await c.put(k, new Response('abc')); const got = await (await c.match(k))?.text(); await caches.delete('teste')
    if (got !== 'abc') throw new Error(`leu ${got}`)
  })
  say('ditado', 'webkitSpeechRecognition' in window)
  await step('mapa', () => until('mapa desenhado', () => map().isStyleLoaded() && map().areTilesLoaded() && map().queryRenderedFeatures().length > 50, 90000))
  await step('gps', () => until('primeira posição', () => fixes > 0 || document.querySelector('.pointer'), 120000))
  await step('voz', async () => {
    let quiet = false
    const l = await Device.addListener('quiet', () => { quiet = true })
    const { voice } = await Device.speak({ text: 'Vire à direita.', pitch: 1, rate: 1, wait: false })
    say('voz escolhida', voice || 'nenhuma em pt-BR')
    await until('fala terminou', () => quiet, 20000); await l.remove()
  })
  await step('rota', async () => {
    map().fire('contextmenu', { lngLat: { toArray: () => [-38.527, -3.7275] }, point: { x: 1, y: 1 } })
    await until('lugar', () => document.querySelector('#b-route')); document.querySelector<HTMLElement>('#b-route')!.click()
    let tries = 1
    await until('caminho salvo', () => {
      // Se o serviço de rotas falhar, o botão volta: toca de novo, como uma pessoa faria.
      const again = document.querySelector<HTMLButtonElement>('#b-route')
      if (again && !again.disabled && tries < 3) { say('rota sem resposta, tentativa', ++tries); say('aviso na tela', text('#toast')); again.click() }
      return text('#sheet').includes('Mapa do caminho salvo')
    }, 120000)
    say('plano', text('#sheet'))
  })
  await wait(4000)
  await step('viagem', async () => {
    document.querySelector<HTMLElement>('#b-go')!.click()
    await until('placa de curva', () => text('#turn'))
    say('PRONTO PARA ANDAR', '')
    await until('andando', () => speed > 5, 240000)
    await wait(8000)
    say('painel', `${text('#turn')} | ${text('#kmh')} | ${text('#sheet')}`)
    say('PRONTO PARA FUNDO', '')
    await until('foi para o fundo', () => document.visibilityState === 'hidden', 240000)
    await until('voltou', () => document.visibilityState === 'visible', 240000)
    say('posições recebidas em segundo plano', hidden)
    if (hidden < 10) throw new Error('parou em segundo plano')
    say('painel depois', `${text('#turn')} | ${text('#sheet')}`)
    // Este caminho não tem radar: o alerta da tela do carro usa um exemplo.
    say('ALERTA DE EXEMPLO', '')
    for (let n = 0; n < 3; n++) {
      for (let m = 160; m > 60; m -= 10) { await Device.car({ kind: 'alert', title: `Radar em ${m} m`, detail: 'Reduza: 72 km/h, limite 50' }); await wait(1000) }
      await Device.car({ kind: 'calm' })
      await wait(3000)
    }
  })
  if (car.open()) {
    await step('destino pelo carro', async () => {
      localStorage.setItem('mp:recentes', JSON.stringify([{ name: 'Theatro José de Alencar', detail: 'Centro', at: [-38.5297, -3.7277] }, { name: 'Praia do Futuro', detail: 'Fortaleza', at: [-38.4549, -3.7466] }]))
      document.querySelector<HTMLElement>('#b-end')!.click()
      await wait(2000)
      say('PRONTO PARA DESTINOS', '')
      await until('viagem começou', () => document.body.classList.contains('nav'), 180000)
      say('painel do destino', `${text('#turn')} | ${text('#sheet')}`)
    })
    await step('voz pelo carro', async () => {
      const on = () => document.querySelector('#b-voice')?.getAttribute('aria-pressed')
      say('PRONTO PARA VOZ', '')
      await until('voz desligada', () => on() === 'false', 120000)
      say('VOZ DESLIGADA', '')
      await until('voz ligada de novo', () => on() === 'true', 120000)
    })
    for (let i = 0; i < 6; i++) { document.querySelector<HTMLElement>('#b-worlds')!.click(); say(`MUNDO ${i}`, document.querySelector('#toast')?.textContent); await wait(15000) }
  }
  say('FIM', '')
})()
