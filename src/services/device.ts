import { bearing, lerp, type LngLat } from '../nav/geo'
import type { Fix } from '../nav/progress'
import type { Route } from '../nav/route'
import type { Copilot } from '../nav/copilots'
import { Device } from './native'

export type LocationError = 'denied' | 'unavailable'

export function watchLocation(onFix: (f: Fix) => void, onError: (e: LocationError) => void): () => void {
  if (__IOS__) {
    const heard = [
      Device.addListener('location', (p) => onFix({ at: [p.lon, p.lat], accuracy: p.accuracy, heading: p.heading ?? null, speed: p.speed ?? null })),
      Device.addListener('locationError', (e) => onError(e.denied ? 'denied' : 'unavailable')),
    ]
    void Promise.all(heard).then(() => Device.startLocation())
    return () => { void Device.stopLocation(); for (const h of heard) void h.then((l) => l.remove()) }
  }
  if (!navigator.geolocation) { onError('unavailable'); return () => {} }
  const id = navigator.geolocation.watchPosition(
    ({ coords: c }) => onFix({ at: [c.longitude, c.latitude], accuracy: c.accuracy, heading: Number.isFinite(c.heading) ? c.heading : null, speed: c.speed }),
    (e) => { if (e.code !== e.TIMEOUT) onError(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable') },
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 },
  )
  return () => navigator.geolocation.clearWatch(id)
}

export const RATES = [1, 4, 8, 16]
const TICK = 0.2

export interface Simulation { stop: () => void; rate: number; cruise: number }

/** Percorre a rota sozinho, mais devagar perto das curvas. `rate` acelera o tempo, não o velocímetro. */
export function simulate(route: Route, onFix: (f: Fix) => void): Simulation {
  let along = 0, i = 0, speed = 6, last = performance.now()
  const step = () => {
    // Tempo real decorrido: num aparelho lento, a viagem não fica mais devagar que o prometido.
    const now = performance.now(), dt = Math.min(0.6, (now - last) / 1000)
    last = now
    const turnIn = Math.min(...route.maneuvers.filter((m) => m.kind !== 'start').map((m) => Math.abs(m.start - along)))
    const goal = Math.min(sim.cruise, 6 + turnIn / 8)
    // Acelera e freia aos poucos, como um carro.
    speed += Math.max(-5 * dt * sim.rate, Math.min(3 * dt * sim.rate, goal - speed))
    along = Math.min(route.length, along + speed * dt * sim.rate)
    while (i < route.coords.length - 2 && route.cum[i + 1] <= along) i++
    const span = route.cum[i + 1] - route.cum[i]
    const at: LngLat = lerp(route.coords[i], route.coords[i + 1], span ? (along - route.cum[i]) / span : 0)
    onFix({ at, accuracy: 5, speed, heading: bearing(route.coords[i], route.coords[i + 1]) })
  }
  const id = setInterval(step, TICK * 1000)
  const sim: Simulation = { rate: 1, cruise: 16, stop: () => clearInterval(id) }
  step()
  return sim
}

/** Bússola do aparelho. No iPhone, só pode ser pedida a partir de um toque. */
export async function watchCompass(onHeading: (deg: number) => void): Promise<void> {
  if (__IOS__) {
    await Device.addListener('heading', (h) => onHeading(h.deg))
    await Device.startHeading()
    return
  }
  const E = (window as any).DeviceOrientationEvent
  if (!E) return
  if (E.requestPermission && (await E.requestPermission().catch(() => 'denied')) !== 'granted') return
  const handler = (e: any) => {
    const h = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : null)
    if (h != null) onHeading(h)
  }
  window.addEventListener('ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation', handler)
}

let talking = false
if (__IOS__) void Device.addListener('quiet', () => { talking = false })

/** Com `wait`, espera a fala atual terminar em vez de cortá-la. */
export function speak(text: string, c: Copilot, wait = false): void {
  if (__IOS__) { talking = true; void Device.speak({ text, pitch: c.pitch, rate: c.rate, wait }).catch(() => { talking = false }); return }
  const s = window.speechSynthesis
  if (!s) return
  if (!wait) s.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'pt-BR'
  u.voice = s.getVoices().find((v) => v.lang.replace('_', '-') === 'pt-BR') ?? null
  u.pitch = c.pitch
  u.rate = c.rate
  s.speak(u)
}
export const speaking = () => __IOS__ ? talking : !!window.speechSynthesis?.speaking
export const hush = () => __IOS__ ? void Device.hush() : window.speechSynthesis?.cancel()

/**
 * Mantém a tela acesa enquanto navega; volta a pedir quando o app reaparece. No app de iPhone, uma viagem
 * de verdade (`real`) também mantém o GPS ligado com a tela apagada.
 */
export function keepAwake(real: boolean): () => void {
  if (__IOS__) { void Device.setTrip({ on: true, real }); return () => void Device.setTrip({ on: false, real }) }
  let lock: any, on = true
  const ask = async () => {
    if (!on || document.visibilityState !== 'visible') return
    try { lock = await (navigator as any).wakeLock?.request('screen'); if (!on) lock?.release() } catch { /* sem suporte ou bateria baixa */ }
  }
  document.addEventListener('visibilitychange', ask)
  void ask()
  return () => { on = false; document.removeEventListener('visibilitychange', ask); lock?.release?.() }
}

export const canDictate = () => 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window
export function dictate(onText: (t: string) => void, onEnd: (ok: boolean) => void): void {
  const R = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
  const r = new R()
  let ok = false
  r.lang = 'pt-BR'
  r.onresult = (e: any) => { ok = true; onText(e.results[0][0].transcript) }
  r.onend = () => onEnd(ok)
  try { r.start() } catch { onEnd(false) }
}
