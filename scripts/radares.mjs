// Baixa os radares fixos do Brasil cadastrados no OpenStreetMap e grava public/radares.json.
// Formato: { data: "AAAA-MM-DD", radares: [[lon, lat, km/h ou 0], ...] }
import { readFileSync, writeFileSync } from 'node:fs'

const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
const QUERY = '[out:json][timeout:170];area["ISO3166-1"="BR"][admin_level=2]->.br;node["highway"="speed_camera"](area.br);out;'
const FILE = new URL('../public/radares.json', import.meta.url)
const TRIES = Number(process.argv[2] ?? 4)

const pause = (s) => new Promise((r) => setTimeout(r, s * 1000))

async function download() {
  for (let i = 0; i < TRIES; i++) {
    for (const url of SERVERS) {
      try {
        const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: QUERY }), headers: { 'User-Agent': 'map-pixel-radares/1.0' }, signal: AbortSignal.timeout(180_000) })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        // Consulta interrompida no servidor também responde 200, com a lista pela metade.
        if (data.remark) throw new Error(data.remark)
        return data
      } catch (e) { console.log(new Date().toISOString().slice(11, 19), new URL(url).host, e.cause?.code ?? e.message) }
    }
    if (i < TRIES - 1) await pause(60)
  }
  throw new Error('Nenhum servidor respondeu')
}

const data = await download()
const seen = new Set()
const radares = data.elements.map(({ lon, lat, tags = {} }) => {
  const kmh = parseInt(tags.maxspeed, 10)
  return [Number(lon.toFixed(5)), Number(lat.toFixed(5)), kmh >= 20 && kmh <= 120 ? kmh : 0]
}).filter((r) => !seen.has(`${r}`) && seen.add(`${r}`)).sort((a, b) => a[0] - b[0] || a[1] - b[1])

let before = 0
try { before = JSON.parse(readFileSync(FILE, 'utf8')).radares.length } catch { /* primeira vez */ }
if (radares.length < Math.max(500, before * 0.8)) throw new Error(`Lista suspeita: ${radares.length} radares, antes eram ${before}`)
writeFileSync(FILE, `{"data":"${data.osm3s.timestamp_osm_base.slice(0, 10)}","radares":[\n${radares.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`)
console.log(`${radares.length} radares (${radares.filter((r) => r[2]).length} com limite), antes ${before}`)
