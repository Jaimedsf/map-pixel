import { addProtocol, AttributionControl, Map as GLMap, Marker, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { drawBadge } from '../art/badges'
import { drawPixelIcon, pixelSvg, PIXEL_ICONS, RADAR_ICON, type IconKey } from '../art/pixelIcons'
import { drawTexture } from '../art/textures'
import { buildStyle, POI_LAYERS, textures } from '../map/style'
import type { PointerOption } from '../art/pointers'
import { distance, lerp, turn, type LngLat } from '../nav/geo'
import type { Place } from '../services/api'
import type { Radar } from '../services/radars'
import { tile, type Tile } from '../services/tiles'
import type { Theme } from '../themes'

setWorkerUrl(workerUrl)
// O mapa pede os blocos ao app, que devolve os guardados ou baixa.
addProtocol('mapa', async ({ url }, stop) => ({ data: await tile(url.slice(7).split('/').map(Number) as Tile, stop.signal) }))

type Mode = 'free' | 'follow' | 'nav'

export class MapView {
  readonly map: GLMap
  mode: Mode = 'free'
  onPick: (p: Place, known: boolean) => void = () => {}
  onUnfollow: () => void = () => {}
  onMe: () => void = () => {}
  onEmpty: () => void = () => {}
  private upright = false
  /** Na simulação acelerada, o personagem precisa alcançar a posição mais rápido. */
  pace = 1
  private me: Marker
  private flag: Marker
  private line: LngLat[] = []
  private radars: Radar[] = []
  private target: { at: LngLat; heading: number } | null = null
  private shown: { at: LngLat; heading: number } | null = null
  private last = 0
  /** Modo que começa quando a câmera termina de chegar; qualquer outro movimento o cancela. */
  private arriving: Mode | null = null
  private awake = false
  private theme!: Theme

  constructor(el: HTMLElement, center: LngLat, zoom: number, theme: Theme) {
    this.map = new GLMap({ container: el, center, zoom, style: { version: 8, sources: {}, layers: [] }, attributionControl: false, maxPitch: 65, fadeDuration: 150 })
    this.map.addControl(new AttributionControl({ compact: true }), 'top-left')
    this.map.on('style.load', () => this.dress())
    this.map.on('error', (e) => { if (navigator.onLine && (e.error as Error | undefined)?.name !== 'AbortError') console.error(e.error?.message ?? 'erro no mapa') })
    // Trechos que falharam sem internet voltam a ser pedidos.
    addEventListener('online', () => { if (this.map.getSource('mapa')) this.map.refreshTiles('mapa') })
    const div = (cls: string) => Object.assign(document.createElement('div'), { className: cls })
    this.me = new Marker({ element: div('pointer'), rotationAlignment: 'map', pitchAlignment: 'map' })
    const mine = this.me.getElement()
    mine.setAttribute('role', 'button')
    mine.setAttribute('aria-label', 'Trocar seu personagem')
    mine.addEventListener('click', (e) => { e.stopPropagation(); this.onMe() })
    this.flag = new Marker({ element: div('flag'), anchor: 'bottom' })
    this.flag.getElement().innerHTML = pixelSvg(PIXEL_ICONS.pin)
    void this.setTheme(theme)

    this.map.on('dragstart', () => this.free())
    this.map.on('moveend', () => { if (this.arriving) { this.mode = this.arriving; this.arriving = null; this.wake() } })
    this.map.on('click', (e) => {
      const r = 12, { x, y } = e.point
      const f = this.map.getLayer('poi') && this.map.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers: POI_LAYERS })[0]
      if (f) this.onPick({ name: f.properties.name, detail: '', at: (f.geometry as any).coordinates, cls: f.properties.class }, true)
      else this.onEmpty()
    })
    this.map.on('contextmenu', (e) => this.onPick({ name: '', detail: '', at: e.lngLat.toArray() as LngLat }, false))
    // O iPhone não dispara "contextmenu" no mapa: o toque longo é medido aqui.
    let press = 0
    const cancel = () => clearTimeout(press)
    this.map.on('touchstart', (e) => {
      cancel()
      if (e.points.length === 1) press = window.setTimeout(() => this.onPick({ name: '', detail: '', at: e.lngLat.toArray() as LngLat }, false), 600)
    })
    for (const ev of ['touchend', 'touchcancel', 'move'] as const) this.map.on(ev, cancel)
  }

  get center(): LngLat { return this.map.getCenter().toArray() as LngLat }

  async setTheme(t: Theme): Promise<void> {
    this.theme = t
    // O mapa desenha os textos com a fonte do sistema se ela não estiver pronta.
    await document.fonts.load(`16px "${t.font.map}"`, 'Aãç').catch(() => {})
    if (this.theme !== t) return
    this.map.setStyle(buildStyle(t), { diff: false })
  }

  /** Personagens de frente ficam em pé, sem girar com a rua. */
  setPointer(o: PointerOption) {
    this.upright = !!o.upright
    this.me.getElement().innerHTML = o.svg
    const side = o.upright ? 'viewport' : 'map'
    this.me.setRotationAlignment(side).setPitchAlignment(side).setRotation(o.upright ? 0 : this.shown?.heading ?? 0)
  }

  private dress() {
    const t = this.theme
    if (!t || !this.map.getLayer('land')) return
    const put = (id: string, img: ImageData, pixelRatio: number) => { if (!this.map.hasImage(id)) this.map.addImage(id, img, { pixelRatio }) }
    for (const [id, tex] of Object.entries(textures(t))) put(id, drawTexture(tex, tex.kind === 'noise' ? 8 : 4), 2)
    for (const key of Object.keys(PIXEL_ICONS) as IconKey[])
      put(`${t.id}/${key}`, t.icons === 'pixel' ? drawPixelIcon(PIXEL_ICONS[key], 4, t.iconOutline) : drawBadge(key, t.icons, 3), t.icons === 'pixel' ? 2 : 3)
    put(`${t.id}/arrow`, arrow(t.road.arrow), 2)
    put(`${t.id}/radar`, drawPixelIcon(RADAR_ICON, 4, t.iconOutline), 2)
    this.setLine(this.line)
    this.setRadars(this.radars)
  }

  setRadars(list: Radar[]) {
    this.radars = list
    const src = this.map.getSource('radares') as GeoJSONSource | undefined
    if (list.length) src?.setData({ type: 'FeatureCollection', features: list.map((r) => ({ type: 'Feature', properties: { kmh: r.kmh ? String(r.kmh) : '' }, geometry: { type: 'Point', coordinates: r.at } })) })
  }

  setLine(coords: LngLat[]) {
    this.line = coords
    const src = this.map.getSource('rota') as GeoJSONSource | undefined
    src?.setData({ type: 'FeatureCollection', features: coords.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] : [] })
  }

  setFlag(at: LngLat | null) { if (at) this.flag.setLngLat(at).addTo(this.map); else this.flag.remove() }

  setMe(at: LngLat, heading: number | null) {
    const h = heading ?? this.target?.heading ?? 0
    this.target = { at, heading: h }
    if (!this.shown || distance(this.shown.at, at) > 300) {
      this.shown = { at, heading: h }
      this.me.setLngLat(at).addTo(this.map)
    }
    this.wake()
  }
  setHeading(h: number) { if (this.target) { this.target.heading = h; this.wake() } }

  /** O laço de animação só roda enquanto há o que mover, para poupar bateria. */
  private wake() {
    if (this.awake) return
    this.awake = true
    this.last = performance.now()
    requestAnimationFrame(this.frame)
  }

  free() {
    this.arriving = null
    if (this.mode === 'free') return
    this.mode = 'free'
    this.onUnfollow()
  }

  show(at: LngLat, zoom = 16, bottom = 220) {
    this.arriving = null
    this.mode = 'free'
    this.map.easeTo({ center: at, zoom: Math.max(this.map.getZoom(), zoom), padding: { top: 0, left: 0, right: 0, bottom }, bearing: 0, pitch: 0, duration: 900 })
  }

  fit(coords: LngLat[], bottom: number) {
    this.arriving = null
    this.mode = 'free'
    const xs = coords.map((c) => c[0]), ys = coords.map((c) => c[1])
    this.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 })
    this.map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: { top: 90, left: 50, right: 70, bottom }, bearing: 0, pitch: 0, duration: 900, maxZoom: 17 })
  }

  follow(mode: 'follow' | 'nav') {
    this.arriving = null
    this.mode = 'free'
    if (!this.target) return
    const h = this.map.getContainer().clientHeight
    const nav = mode === 'nav'
    this.map.easeTo({ center: this.target.at, zoom: nav ? 17.2 : Math.max(16, this.map.getZoom()), pitch: nav ? 50 : 0, bearing: nav ? this.target.heading : 0,
      padding: { top: nav ? h * 0.4 : 0, bottom: nav ? 90 : 80, left: 0, right: 0 }, duration: 800 })
    this.arriving = mode
  }

  private frame = (now: number) => {
    const dt = Math.min(0.1, Math.max(0, now - this.last) / 1000)
    let moving = false
    this.last = now
    if (this.target && this.shown) {
      const k = 1 - Math.exp(-dt * (2.4 + this.pace * 0.6))
      const d = turn(this.shown.heading, this.target.heading)
      if (distance(this.shown.at, this.target.at) > 0.05 || Math.abs(d) > 0.2) {
        moving = true
        this.shown = { at: lerp(this.shown.at, this.target.at, k), heading: (this.shown.heading + d * k + 360) % 360 }
        this.me.setLngLat(this.shown.at).setRotation(this.upright ? 0 : this.shown.heading)
        if (this.mode !== 'free' && !this.map.isZooming())
          this.map.jumpTo(this.mode === 'nav' ? { center: this.shown.at, bearing: this.shown.heading } : { center: this.shown.at })
      }
    }
    if (moving) requestAnimationFrame(this.frame); else this.awake = false
  }
}

function arrow(color: string): ImageData {
  const c = document.createElement('canvas')
  c.width = c.height = 24
  const g = c.getContext('2d')!
  g.strokeStyle = color; g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round'
  g.beginPath(); g.moveTo(5, 12); g.lineTo(19, 12); g.moveTo(13, 6); g.lineTo(19, 12); g.lineTo(13, 18); g.stroke()
  return g.getImageData(0, 0, 24, 24)
}
