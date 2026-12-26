import './style.css'
import { badgeSvg } from './art/badges'
import { pixelSvg, PIXEL_ICONS, RADAR_ICON, type IconKey } from './art/pixelIcons'
import { iconFor } from './art/poi'
import { pointersOf } from './art/pointers'
import { UI, turnIcon } from './app/icons'
import { MapView } from './app/mapview'
import { copilotFace, worldPreview } from './app/previews'
import { Announcer, COPILOTS, spokenDistance } from './nav/copilots'
import { formatClock, formatDistance, formatDuration } from './nav/format'
import { distance, type LngLat } from './nav/geo'
import { Tracker, usable, type Fix } from './nav/progress'
import type { Route } from './nav/route'
import { getLimits, getRoute, limitAt, placeAt, reason, search, type Place, type SpeedLimit, findHouse } from './services/api'
import { book, entries, loadNearby, suggest } from './services/nearby'
import { skipDrawing } from './fakegl'
import { car } from './services/car'
import { canDictate, dictate, hush, keepAwake, RATES, simulate, speak, speaking, type Simulation, watchCompass, watchLocation } from './services/device'
import { loadRadars, radarAhead, radarsAlong, simulatedSpeed, speeding, type RadarOnRoute } from './services/radars'
import { endTrip, openTrip, savedRoute, saveRoute, startTrip } from './services/saved'
import { forget, keep, persist, tilesAlong, tilesAround, usage, type Progress } from './services/tiles'
import { THEMES, themeById } from './themes'

const store = {
  get(k: string) { try { return localStorage.getItem(`mp:${k}`) } catch { return null } },
  set(k: string, v: string) { try { localStorage.setItem(`mp:${k}`, v) } catch { /* modo privado */ } },
}
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

let theme = themeById(store.get('theme'))
let copilot = COPILOTS.find((c) => c.id === store.get('copilot')) ?? COPILOTS[0]
let voice = store.get('voice') !== 'off'
let warnRadars = store.get('radares') !== 'off'

$('#ui').innerHTML = `
  <section id="turn" class="card" aria-live="polite" hidden></section>
  <div id="speed" hidden><div id="radar" class="card" hidden></div><div id="limit" hidden></div><div id="kmh"></div></div>
  <div id="slow" class="card" role="alert" hidden></div>
  <div id="tools" class="card">
    <button id="b-worlds" aria-label="Trocar de mundo">${UI.layers}</button>
    <button id="b-locate" aria-label="Minha localização">${UI.locate}</button>
  </div>
  <div id="toast" class="card" role="status"></div>
  <section id="sheet" class="card"></section>`

let start: { at: LngLat; zoom: number } = { at: [-38.5135, -3.7215], zoom: 15.6 }
try { const s = JSON.parse(store.get('view') ?? ''); if (Array.isArray(s.at) && s.at.every(Number.isFinite) && Number.isFinite(s.zoom)) start = s } catch { /* primeira visita */ }
if (__SELFTEST__) skipDrawing()
const view = new MapView($('#map'), start.at, start.zoom, theme)
if (import.meta.env.DEV || __SELFTEST__ || location.hash === '#teste') (window as any).__map = view.map

// ---------- aparência ----------
function applyTheme() {
  const s = document.documentElement.style, u = theme.ui
  for (const [k, v] of Object.entries(u)) s.setProperty(`--${k}`, v)
  s.setProperty('--font', `"${theme.font.map}"`)
  document.documentElement.dataset.world = theme.id
  document.documentElement.style.colorScheme = theme.dark ? 'dark' : 'light'
  $<HTMLMetaElement>('meta[name=theme-color]').content = u.bg
}
applyTheme()
const icon = (k: IconKey) => (theme.icons === 'pixel' ? pixelSvg(PIXEL_ICONS[k], theme.iconOutline) : badgeSvg(k, theme.icons))

let toastTimer = 0
function toast(msg: string) {
  $('#toast').textContent = msg
  $('#toast').classList.add('on')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => $('#toast').classList.remove('on'), 4500)
}

// ---------- painel de baixo ----------
const sheet = $('#sheet')
function panel(kind: string, html: string) {
  sheet.dataset.kind = kind
  document.body.classList.remove('searching')
  sheet.innerHTML = html
  document.body.dataset.panel = kind
}
const on = (sel: string, fn: (e: Event) => void) => $(sel).addEventListener('click', fn)

let results: Place[] = []
let query: AbortController | undefined
let typing = false

const here = (): LngLat => me?.at ?? view.center
const rows = (list: Place[]) => list.map((p, i) =>
  `<button class="row" data-i="${i}"><span class="ico">${icon(iconFor(p.cls))}</span><span><b>${esc(p.name)}</b>${p.detail ? `<small>${esc(p.detail)}</small>` : ''}</span><span class="km">${formatDistance(distance(here(), p.at))}</span></button>`).join('')
function pickable() {
  document.querySelectorAll<HTMLElement>('#results [data-i]').forEach((r) => r.addEventListener('click', () => {
    const p = results[+r.dataset.i!]
    ;(document.activeElement as HTMLElement)?.blur()
    if (!p.house) { pick(p, true); return }
    choose(p, 'Localizando o número…')
    const id = request
    void findHouse(p).then((full) => { if (id === request && sheet.dataset.kind === 'place') choose(full) })
  }))
}

// Últimos destinos: ficam só neste aparelho.
const recents = (): Place[] => {
  try {
    const l = JSON.parse(store.get('recentes') ?? '[]')
    return Array.isArray(l) ? l.filter((p) => typeof p?.name === 'string' && Array.isArray(p.at) && p.at.length === 2 && p.at.every(Number.isFinite)) : []
  } catch { return [] }
}
function remember({ name, detail, at, cls }: Place) {
  if (name === 'Ponto no mapa') return
  store.set('recentes', JSON.stringify([{ name, detail, at, cls }, ...recents().filter((p) => p.name !== name || distance(p.at, at) > 100)].slice(0, 5)))
}
const carPlaces = () => car.places(recents().map((p) => ({ name: p.name, detail: [me && formatDistance(distance(me.at, p.at)), p.detail].filter(Boolean).join(' · ') })))

/** Destino escolhido na tela do carro: traça a rota e já começa a viagem. */
async function goFromCar(index: number) {
  const to = recents()[index]
  if (!to) return
  if (!me) { car.notice('Ainda não achei sua localização. Tente de novo em instantes.'); return }
  if (nav) endNav()
  choose(to)
  await plan()
  if (place !== to) return
  if (route) navigate(false)
  else car.notice('Não consegui traçar a rota. Tente de novo.')
}
function showRecents() {
  results = recents()
  $('#results').innerHTML = results.length ? `<p class="note">Últimos destinos</p>${rows(results)}<button class="row find" id="b-forget"><span class="ico">${UI.close}</span><span><b>Limpar destinos</b></span></button>` : ''
  if (!results.length) return
  pickable()
  on('#b-forget', () => { store.set('recentes', '[]'); showRecents(); carPlaces() })
}

function home() {
  place = null; route = null; request++
  query?.abort()
  stopKeeping()
  view.setLine([]); view.setFlag(null)
  panel('home', `
    <form id="find" role="search">
      <span class="lead">${UI.search}</span>
      <input id="q" type="search" placeholder="Para onde?" aria-label="Para onde?" autocomplete="off" enterkeyhint="search">
      ${canDictate() ? `<button type="button" id="b-mic" aria-label="Buscar por voz">${UI.mic}</button>` : ''}
      <button type="button" id="b-set" aria-label="Ajustes">${UI.gear}</button>
    </form>
    <div id="results"></div>`)
  const q = $<HTMLInputElement>('#q')
  // O teclado cobre a parte de baixo da tela: a busca sobe enquanto está em uso.
  q.addEventListener('focus', () => document.body.classList.add('searching'))
  q.addEventListener('blur', () => setTimeout(() => { if (q.isConnected && !q.value && document.activeElement !== q) { document.body.classList.remove('searching'); $('#results').innerHTML = '' } }, 200))
  // Com o mouse, tocar numa linha não pode tirar o foco antes do clique.
  $('#results').addEventListener('mousedown', (e) => e.preventDefault())
  const go = () => { typing = false; q.blur(); void runSearch(q.value) }
  const hint = () => {
    const text = q.value.trim()
    if (text.length < 2) { showRecents(); return }
    results = suggest(entries(), text, here(), book)
    $('#results').innerHTML = rows(results) + `<button class="row find" id="b-find"><span class="ico">${UI.search}</span><span><b>Buscar “${esc(text)}”</b><small>em todo o mapa</small></span></button>`
    pickable()
    on('#b-find', go)
  }
  q.addEventListener('input', () => { query?.abort(); typing = true; hint() })
  q.addEventListener('focus', () => {
    if (!q.value) showRecents()
    // As sugestões vêm dos dados do mapa em volta; cada anel que chega completa a lista.
    void loadNearby(here(), () => { if (typing && q.isConnected) hint() }).catch(() => {})
  })
  $('#find').addEventListener('submit', (e) => { e.preventDefault(); go() })
  on('#b-set', settings)
  if (canDictate()) on('#b-mic', () => {
    $('#b-mic').classList.add('live')
    dictate((t) => { typing = false; q.value = t; void runSearch(t) }, (ok) => { document.querySelector('#b-mic')?.classList.remove('live'); if (!ok) toast('Não entendi. Tente de novo ou digite o destino.') })
  })
}

async function runSearch(text: string) {
  query?.abort()
  const box = document.querySelector('#results')
  if (!box) return
  const q = text.trim()
  if (q.length < 2) { box.innerHTML = ''; return }
  const mine = (query = new AbortController())
  box.innerHTML = '<p class="note">Procurando…</p>'
  try {
    const found = await search(q, here(), mine.signal)
    if (mine.signal.aborted) return
    results = found
    box.innerHTML = found.length
      ? rows(found)
      : `<p class="note">Não achei “${esc(q)}”. Tente o nome completo, o bairro ou o CEP. Você também pode segurar o dedo no ponto do mapa.</p>`
    pickable()
  } catch (e) {
    if (!mine.signal.aborted) box.innerHTML = `<p class="note">A busca não respondeu. Tente de novo em instantes.<br>Motivo: ${esc(reason(e))}</p>`
  }
}

// ---------- destino e rota ----------
let me: Fix | null = null
let place: Place | null = null
let route: Route | null = null
let origin: LngLat = start.at
let request = 0

function choose(p: Place, busy?: string) {
  if (!place) origin = view.center
  stopKeeping()
  place = p; route = null; request++
  view.setFlag(p.at); view.setLine([]); view.show(p.at)
  placeCard(busy)
}

const placeHead = () => `<header><span class="ico big">${icon(iconFor(place!.cls))}</span><div><h2>${esc(place!.name)}</h2><p>${esc(place!.detail)}</p></div><button id="b-x" aria-label="Fechar">${UI.close}</button></header>`

function placeCard(busy?: string) {
  panel('place', `${placeHead()}<button id="b-route" class="main" ${busy ? 'disabled' : ''}>${busy ?? 'Traçar rota'}</button>`)
  on('#b-x', home)
  on('#b-route', plan)
}

async function plan() {
  if (!place) return
  const id = ++request
  const gps = me
  placeCard('Calculando rota…')
  try {
    const from = gps?.at ?? origin
    let r: Route, limits: SpeedLimit[] = []
    try { r = await getRoute(from, place.at); if (id === request) saveRoute(place.at, r) } catch (e) {
      const old = id === request && savedRoute(place.at, from)
      if (!old) throw e
      r = old.route; limits = old.limits
      toast('Sem resposta do serviço de rotas: usando a rota salva neste aparelho.')
    }
    if (id !== request) return
    route = r; knownLimits = limits
    remember(place)
    carPlaces()
    view.setLine(r.coords)
    panel('plan', `${placeHead()}
      <div class="stats"><div><b>${formatDuration(r.duration)}</b><small>tempo</small></div><div><b>${formatDistance(r.length)}</b><small>distância</small></div><div><b>${formatClock(new Date(Date.now() + r.duration * 1000))}</b><small>chegada</small></div></div>
      ${gps ? '' : '<p class="note">Sem sua localização: a rota sai do centro do mapa. Você pode simular.</p>'}
      <p class="note" id="trip" role="status"><span id="t-map"></span><span id="t-radar"></span></p>
      <div class="pair">${gps ? '<button id="b-go" class="main">Iniciar</button>' : ''}<button id="b-sim" class="${gps ? 'alt' : 'main'}">Simular</button></div>`)
    on('#b-x', home)
    if (gps) on('#b-go', () => navigate(false))
    on('#b-sim', () => navigate(true))
    prepare(r)
    view.fit(r.coords, sheet.offsetHeight + 60)
  } catch (e) {
    if (id !== request) return
    placeCard()
    toast(`Não consegui traçar a rota. Motivo: ${reason(e)}`)
  }
}

/** Antes de sair: guarda o mapa do caminho e do destino e acha os radares da rota. */
let stopKeeping = () => {}
let knownLimits: SpeedLimit[] = []
function prepare(r: Route) {
  stopKeeping()
  persist()
  const show = (id: string, text: string) => { const el = document.querySelector(id); if (el) el.textContent = text }
  stopKeeping = keep(tilesAlong(r.coords), (p) => show('#t-map', keepText(p)))
  onRoute = []
  loadRadars().then(({ radars }) => {
    if (route !== r) return
    onRoute = radarsAlong(r, radars)
    show('#t-radar', ` ${onRoute.length === 1 ? '1 radar' : `${onRoute.length || 'Nenhum'} radar${onRoute.length ? 'es' : ''}`} no caminho${onRoute.length ? '' : ' na nossa lista'}.`)
  }).catch(() => {})
}
const keepText = (p: Progress) => p.complete ? 'Mapa do caminho salvo.' : p.waiting ? 'Mapa salvo em parte. Continuo quando a internet voltar.' : `Salvando o mapa do caminho… ${Math.floor((p.done / p.total) * 100)}%`

// ---------- navegação ----------
let onRoute: RadarOnRoute[] = []
interface Nav { radars: RadarOnRoute[]; warned: RadarOnRoute | null; told: RadarOnRoute | null; sim: Simulation | null; route: Route; tracker: Tracker; announcer: Announcer; limits: SpeedLimit[]; simulated: boolean; rate: number; stop: () => void; rerouting: boolean; retryAt: number; seen: number; lost: boolean }
let nav: Nav | null = null
let cooldown = 0

function setVoice(on: boolean) {
  voice = on; store.set('voice', on ? 'on' : 'off')
  if (!on) hush()
  car.voice(on)
  const b = document.querySelector('#b-voice')
  if (b) { b.innerHTML = on ? UI.sound : UI.mute; b.setAttribute('aria-pressed', String(on)) }
  const s = document.querySelector<HTMLInputElement>('#s-voice')
  if (s) s.checked = on
}
const say = (t: string, wait = false) => { if (voice) speak(t, copilot, wait) }

function loadLimits(n: Nav, r: Route) {
  getLimits(r).then((l) => { if (n.route === r) { n.limits = l; if (place) saveRoute(place.at, r, l) } }).catch(() => {})
}

function navigate(simulated: boolean) {
  if (!route || !place) return
  const wake = keepAwake(!simulated)
  const n: Nav = (nav = { radars: onRoute, warned: null, told: null, sim: null, route, tracker: new Tracker(route), announcer: new Announcer(copilot), limits: knownLimits, simulated, rate: 1, rerouting: false, retryAt: 0, seen: Date.now(), lost: false, stop: wake })
  loadLimits(n, route)
  document.body.classList.add('nav')
  car.trip(place.name, place.at, route.length, route.duration)
  document.body.classList.toggle('simulated', simulated)
  document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
  $('#turn').hidden = false
  panel('nav', `${simulated ? `<div class="rates" role="group" aria-label="Velocidade da simulação">${RATES.map((r) => `<button data-r="${r}" aria-pressed="${r === 1}">${r}x</button>`).join('')}</div>` : ''}<div class="stats"><div><b id="n-eta"></b><small>chegada</small></div><div><b id="n-time"></b><small>tempo</small></div><div><b id="n-dist"></b><small>distância</small></div></div>
    <button id="b-voice" aria-label="Voz do copiloto" aria-pressed="${voice}">${voice ? UI.sound : UI.mute}</button><button id="b-end" class="end">Sair</button>`)
  on('#b-end', () => endNav())
  on('#b-voice', () => setVoice(!voice))
  say(copilot.hello)
  if (!simulated) startTrip(place)
  if (simulated) {
    const sim = (n.sim = simulate(route, navFix))
    n.stop = () => { sim.stop(); view.pace = 1; wake() }
    const buttons = sheet.querySelectorAll<HTMLElement>('[data-r]')
    buttons.forEach((b) => b.addEventListener('click', () => {
      sim.rate = n.rate = view.pace = Number(b.dataset.r)
      buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
    }))
  }
  else {
    if (me) navFix(me)
    let tick = Date.now()
    const watch = setInterval(() => {
      // Ao voltar do segundo plano, as posições guardadas ainda vão chegar: dá um tempo antes de avisar.
      const slept = Date.now() - tick > 5000
      tick = Date.now()
      if (slept) { n.seen = tick; return }
      // Parado no sinal, alguns aparelhos deixam de mandar posição: só avisa se estava andando.
      if (!n.lost && (me?.speed ?? 0) > 2 && Date.now() - n.seen > 12000) { n.lost = true; $('#turn').classList.add('lost'); $('#slow').hidden = true; car.calm(); toast('Sinal de GPS fraco. Siga a via até ele voltar.') }
    }, 2000)
    n.stop = () => { clearInterval(watch); wake() }
  }
  view.follow('nav')
}

function navFix(fix: Fix) {
  if (!nav || !usable(fix)) return
  nav.seen = Date.now()
  if (nav.lost) { nav.lost = false; $('#turn').classList.remove('lost') }
  const n = nav, p = n.tracker.update(fix), speed = fix.speed ?? 0
  if (p.arrived) { arrive(); return }
  view.setMe(p.offRoute ? fix.at : p.at, p.offRoute ? fix.heading ?? p.bearing : p.bearing)
  const line = [p.at, ...n.route.coords.slice(p.segment + 1)]
  view.setLine(line)
  car.me(p.offRoute ? fix.at : p.at, p.offRoute ? fix.heading ?? p.bearing : p.bearing, line)
  if (p.offRoute) void reroute(n, fix)

  const street = p.next.kind === 'arrive' ? place!.name : p.next.street || 'Continue na rota'
  $('#turn').innerHTML = `${turnIcon(p.next.kind)}<div><b>${n.rerouting ? 'Recalculando…' : formatDistance(p.toNext)}</b><span>${esc(street)}${p.next.exit ? ` · ${p.next.exit}ª saída` : ''}</span></div>`
  car.guide({ kind: p.next.kind, street: n.rerouting ? 'Recalculando…' : street, toNext: p.toNext, index: p.next.index, remaining: p.remaining, time: p.remainingTime })
  $('#n-eta').textContent = formatClock(new Date(Date.now() + p.remainingTime * 1000))
  $('#n-time').textContent = formatDuration(p.remainingTime)
  $('#n-dist').textContent = formatDistance(p.remaining)
  const kmh = Math.round(speed * 3.6), max = limitAt(n.limits, p.along)
  $('#speed').hidden = false
  $('#kmh').innerHTML = `<b>${kmh}</b><small>km/h</small>`
  $('#kmh').classList.toggle('over', max !== null && kmh > max)
  $('#limit').hidden = max === null
  $('#limit').textContent = String(max ?? '')
  warnRadar(n, p.offRoute ? null : p.along, speed, max)
  if (!n.rerouting && !p.offRoute) { const line = n.announcer.next(p, speed, n.rate); if (line && !(n.rate > 1 && speaking())) say(line) }
}

function warnRadar(n: Nav, at: number | null, speed: number, road: number | null) {
  const along = at ?? 0, r = warnRadars && at !== null ? radarAhead(n.radars, along, speed, n.warned) : null
  if (n.sim) n.sim.cruise = simulatedSpeed(road, r, along)
  const kmh = Math.round(speed * 3.6), over = speeding(r, road, kmh)
  $('#radar').hidden = !r
  $('#slow').hidden = over === null
  if (over === null) car.calm()
  if (!r) return
  if (over !== null) {
    car.alert(`Radar em ${formatDistance(r.along - along)}`, `Reduza: ${kmh} km/h, limite ${over}`)
    $('#slow').innerHTML = `<b>Reduza! Fotossensor em ${formatDistance(r.along - along)}</b><div><span><strong>${kmh}</strong><small>km/h</small></span><span class="sign">${over}</span></div>`
    if (r !== n.told && r === n.warned && r.along - along < 160 && !(n.rate > 1 && speaking())) { n.told = r; say(`Reduza. Limite de ${over}.`, true) }
  }
  $('#radar').innerHTML = `${pixelSvg(RADAR_ICON)}<b>${formatDistance(r.along - along)}</b>`
  if (r === n.warned) return
  n.warned = r
  if (!(n.rate > 1 && speaking())) say(`Radar em ${spokenDistance(r.along - along)}.${r.kmh ? ` Limite de ${r.kmh}.` : ''}`, true)
}

async function reroute(n: Nav, fix: Fix) {
  if (n.rerouting || Date.now() < n.retryAt || !place) return
  if (!navigator.onLine) { n.retryAt = Date.now() + 15000; toast('Sem internet para recalcular. Volte para a linha da rota, se puder.'); return }
  n.rerouting = true
  say(copilot.reroute)
  try {
    const r = await getRoute(fix.at, place.at, (fix.speed ?? 0) > 2 ? fix.heading : null)
    if (nav !== n) return
    n.limits = []; n.radars = []
    loadRadars().then(({ radars }) => { if (n.route === r) n.radars = radarsAlong(r, radars) }).catch(() => {})
    n.route = r; n.tracker = new Tracker(r); n.announcer = new Announcer(copilot)
    loadLimits(n, r)
  } catch {
    if (nav === n) toast('Sem resposta do serviço de rotas. Vou tentar de novo.')
  } finally { n.rerouting = false; n.retryAt = Date.now() + 10000 }
}

function endNav(quiet = false) {
  car.end(quiet)
  endTrip()
  nav?.stop()
  if (!quiet) hush()
  const simulated = nav?.simulated
  nav = null
  document.body.classList.remove('nav', 'simulated')
  $('#turn').hidden = true; $('#turn').classList.remove('lost'); $('#speed').hidden = true; $('#slow').hidden = true
  if (simulated && me) view.setMe(me.at, me.heading ?? 0)
  const at = view.center
  home()
  view.show(at, 15, 80)
}

function arrive() {
  const name = place!.name
  say(copilot.arrive)
  endNav(true)
  panel('done', `<div class="done"><span class="ico huge">${pixelSvg(PIXEL_ICONS.star)}</span><h2>Fase concluída!</h2><p>${esc(name)}</p><button id="b-ok" class="main">Continuar</button></div>`)
  on('#b-ok', home)
}

// ---------- mundos e ajustes ----------
function back() { if (!nav) home() }

function worlds() {
  if (nav) { // durante a navegação, um toque passa para o próximo mundo
    setWorld(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length].id)
    toast(theme.name)
    return
  }
  if (sheet.dataset.kind === 'worlds') return back()
  panel('worlds', `<header><div><h2>Escolha seu mundo</h2></div><button id="b-x" aria-label="Fechar">${UI.close}</button></header>
    <div class="worlds">${THEMES.map((t) => `<button data-w="${t.id}" aria-pressed="${t === theme}"><img alt="" src="${worldPreview(t)}"><b>${t.name}</b><small>${t.blurb}</small></button>`).join('')}</div>`)
  on('#b-x', back)
  sheet.querySelectorAll<HTMLElement>('[data-w]').forEach((b) => b.addEventListener('click', () => {
    setWorld(b.dataset.w!)
    sheet.querySelectorAll('[data-w]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
  }))
}

function setWorld(id: string) {
  theme = themeById(id)
  store.set('theme', theme.id)
  applyTheme()
  void view.setTheme(theme)
  dressMe()
}

const dressMe = () => { view.setPointer(pointer()); car.look(theme, pointer()) }
const pointerKey = () => `pointer:${theme.id}`
const pointer = () => { const all = pointersOf(theme); return all.find((o) => o.id === store.get(pointerKey())) ?? all[0] }

/** Troca o personagem do mundo atual. Durante a viagem, cada toque passa para o próximo. */
function characters() {
  const all = pointersOf(theme)
  if (nav) {
    const next = all[(all.findIndex((o) => o.id === pointer().id) + 1) % all.length]
    store.set(pointerKey(), next.id)
    dressMe()
    toast(next.name)
    return
  }
  if (place) return
  panel('characters', `<header><div><h2>Quem é você no mapa?</h2><p>Personagens do mundo ${esc(theme.name)}</p></div><button id="b-x" aria-label="Fechar">${UI.close}</button></header>
    <div class="worlds chars">${all.map((o) => `<button data-p="${o.id}" aria-pressed="${o.id === pointer().id}"><span class="char">${o.svg}</span><b>${o.name}</b></button>`).join('')}</div>`)
  on('#b-x', back)
  sheet.querySelectorAll<HTMLElement>('[data-p]').forEach((b) => b.addEventListener('click', () => {
    store.set(pointerKey(), b.dataset.p!)
    dressMe()
    sheet.querySelectorAll('[data-p]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
  }))
}

const none = () => {}
let stopArea: () => void = none

function settings() {
  panel('settings', `<header><div><h2>Seu copiloto</h2></div><button id="b-x" aria-label="Fechar">${UI.close}</button></header>
    <div class="pilots">${COPILOTS.map((c) => `<button data-c="${c.id}" aria-pressed="${c === copilot}">${copilotFace(c.id)}<span><b>${c.name}</b><small>${c.blurb}</small></span></button>`).join('')}</div>
    <button class="alt" id="b-char">Trocar personagem do mapa</button>
    <label class="switch"><span>Avisar radares</span><input id="s-radar" type="checkbox" ${warnRadars ? 'checked' : ''}></label>
    <label class="switch"><span>Falar instruções</span><input id="s-voice" type="checkbox" ${voice ? 'checked' : ''}></label>
    <h2>Mapa sem internet</h2>
    <p class="note" id="s-use" role="status">O caminho de cada rota é salvo sozinho. Você também pode guardar a região onde está.</p>
    <div class="pair"><button class="alt" id="b-area">Salvar esta região</button><button class="alt" id="b-wipe">Apagar mapas</button></div>
    <p class="note">Radares: OpenStreetMap<span id="s-date"></span>. A lista pode estar incompleta ou desatualizada.</p>
    <p class="note">Mapa © OpenStreetMap, OpenMapTiles e OpenFreeMap. Busca por Nominatim. Rotas por Valhalla (FOSSGIS). Para buscar ou traçar rotas, os pontos escolhidos e sua posição são enviados a esses serviços.<br>Versão ${__VERSION__}</p>`)
  on('#b-x', back)
  on('#b-char', characters)
  $<HTMLInputElement>('#s-radar').addEventListener('change', (e) => { warnRadars = (e.target as HTMLInputElement).checked; store.set('radares', warnRadars ? 'on' : 'off') })
  const note = (t: string) => { const el = document.querySelector('#s-use'); if (el) el.textContent = t }
  const size = async () => { const mb = (await usage()) / 1e6; return `${mb.toLocaleString('pt-BR', { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB usados neste aparelho.` }
  loadRadars().then(({ date }) => { const el = document.querySelector('#s-date'); if (el) el.textContent = `, ${date.split('-').reverse().join('/')}` }).catch(() => {})
  void size().then((t) => { if (stopArea === none) note(`O caminho de cada rota é salvo sozinho. ${t}`) })
  on('#b-area', () => {
    persist()
    stopArea()
    // Uma cidade inteira: 15 km para cada lado.
    stopArea = keep(tilesAround(here(), 15), (p) => {
      if (p.complete) { stopArea = none; void size().then((t) => note(`Região salva. ${t}`)); toast('Região salva para usar sem internet.') }
      else note(p.waiting ? 'Salvo em parte. Continuo quando a internet voltar.' : `Salvando a região… ${Math.floor((p.done / p.total) * 100)}%`)
    })
  })
  on('#b-wipe', () => { stopArea(); stopArea = none; void forget().then(size).then((t) => note(`Mapas apagados. ${t}`)) })
  $<HTMLInputElement>('#s-voice').addEventListener('change', (e) => { setVoice((e.target as HTMLInputElement).checked) })
  sheet.querySelectorAll<HTMLElement>('[data-c]').forEach((b) => b.addEventListener('click', () => {
    copilot = COPILOTS.find((c) => c.id === b.dataset.c)!
    store.set('copilot', copilot.id)
    sheet.querySelectorAll('[data-c]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
    say(copilot.hello)
  }))
}

// ---------- localização ----------
let stopWatch = () => {}
let compass = false
function locate(asked: boolean) {
  stopWatch()
  let first = true
  stopWatch = watchLocation((f) => {
    const previous = me
    me = f
    if (nav) { if (!nav.simulated) navFix(f); return }
    view.setMe(f.at, (f.speed ?? 0) > 1 ? f.heading ?? null : null)
    car.me(f.at, (f.speed ?? 0) > 1 ? f.heading ?? null : null)
    if (first && (asked || !previous) && !place) view.follow('follow')
    first = false
  }, (e) => {
    if (e === 'denied') { me = null; stopWatch() }
    if (e === 'denied' || asked) toast(e === 'denied' ? `Localização bloqueada. Libere ${__IOS__ ? 'em Ajustes → Map Pixel → Localização' : 'nos ajustes do navegador'} para navegar.` : 'Ainda sem sinal de GPS.')
  })
}
on('#b-worlds', worlds)
on('#b-locate', () => {
  if (!compass) { compass = true; void watchCompass((h) => { if (!nav && (me?.speed ?? 0) <= 1) view.setHeading(h) }) }
  if (nav) view.follow('nav')
  else if (me) view.follow('follow')
  else locate(true)
})
/** Escolhe um lugar; o endereço que faltar é buscado em seguida. */
function pick(p: Place, known: boolean) {
  if (nav) return
  choose(known ? p : { ...p, name: 'Ponto no mapa' })
  if (known) return
  const id = request
  void placeAt(p.at).then((full) => { if (id === request && sheet.dataset.kind === 'place') { place = full; placeCard() } })
}
view.onPick = pick
view.onMe = characters
// Tocar no mapa vazio fecha a busca.
view.onEmpty = () => { if (!nav && sheet.dataset.kind === 'home' && document.body.classList.contains('searching')) home() }
view.map.on('moveend', () => {
  if (nav) return
  clearTimeout(cooldown)
  cooldown = window.setTimeout(() => store.set('view', JSON.stringify({ at: view.center, zoom: view.map.getZoom() })), 500)
})

// ---------- atualização do app ----------
if (!__IOS__ && import.meta.env.PROD && 'serviceWorker' in navigator) {
  const sw = navigator.serviceWorker
  const updating = !!sw.controller
  // Uma versão nova assume sozinha, mas nunca no meio de uma viagem ou de uma busca.
  let pending = false
  const swap = () => { if (pending && !nav && sheet.dataset.kind === 'home' && !document.body.classList.contains('searching')) location.reload() }
  sw.addEventListener('controllerchange', () => { if (updating) { pending = true; swap() } })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    swap()
    void sw.getRegistration().then((r) => r?.update()).catch(() => {})
  })
}

// O painel de busca cabe no espaço que sobra acima do teclado.
const fit = () => document.documentElement.style.setProperty('--vv', `${window.visualViewport?.height ?? innerHeight}px`)
window.visualViewport?.addEventListener('resize', fit)
fit()

car.voice(voice)
car.start({ end: () => { if (nav) endNav() }, voice: () => setVoice(!voice), list: carPlaces, go: (i) => void goFromCar(i) })
dressMe()
home()
locate(false)
loadRadars().then(({ radars }) => view.setRadars(radars)).catch(() => {})

// O celular pode fechar o app no meio da viagem: oferece voltar para ela.
const open = openTrip()
if (open) {
  panel('resume', `<header><div><h2>Continuar a viagem?</h2><p>${esc(open.name)}</p></div></header><div class="pair"><button id="b-resume" class="main">Continuar</button><button id="b-drop" class="alt">Agora não</button></div>`)
  on('#b-drop', () => { endTrip(); home() })
  on('#b-resume', async () => {
    choose(open, 'Procurando sua localização…')
    const id = request
    for (let i = 0; i < 40 && !me; i++) await new Promise((r) => setTimeout(r, 250))
    if (id === request) void plan()
  })
}

if (__SELFTEST__) void import('./selftest')
