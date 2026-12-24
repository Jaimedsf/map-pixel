const n = (v: number, digits = 0) => v.toLocaleString('pt-BR', { maximumFractionDigits: digits })

export function formatDistance(m: number): string {
  const rounded = Math.round(m / 10) * 10
  if (rounded < 1000) return `${rounded} m`
  return `${n(m / 1000, m < 10000 ? 1 : 0)} km`
}

export function formatDuration(s: number): string {
  const min = Math.max(1, Math.round(s / 60))
  if (min < 60) return `${min} min`
  return min % 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min / 60} h`
}

export const formatClock = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
