import type { Progress } from './progress'
import type { Maneuver } from './route'

export interface Copilot {
  id: string
  name: string
  blurb: string
  pitch: number
  rate: number
  hello: string
  arrive: string
  reroute: string
  far(distance: string, action: string): string
  near(action: string): string
}

export const COPILOTS: Copilot[] = [
  {
    id: 'bia', name: 'Bia Bloco', blurb: 'Direta e animada', pitch: 1.15, rate: 1.05,
    hello: 'Rota pronta. Bora!', arrive: 'Você chegou. Fase concluída!', reroute: 'Opa, mudamos de caminho. Recalculando.',
    far: (d, a) => `Em ${d}, ${a}.`, near: (a) => `Agora, ${a}.`,
  },
  {
    id: 'capitao', name: 'Capitão Maré', blurb: 'Lobo do mar', pitch: 0.7, rate: 0.95,
    hello: 'Içar velas, marujo! O tesouro nos espera.', arrive: 'Terra à vista! Baixar âncora, chegamos.',
    reroute: 'O vento mudou, marujo. Traçando novo rumo.',
    far: (d, a) => `Marujo, em ${d}, ${a}.`, near: (a) => `Todo o leme! ${a}.`,
  },
  {
    id: 'unidade', name: 'Unidade 7', blurb: 'Robô de precisão', pitch: 0.45, rate: 1.1,
    hello: 'Sistemas online. Navegação iniciada.', arrive: 'Destino alcançado. Missão cumprida.',
    reroute: 'Desvio detectado. Recalculando trajetória.',
    far: (d, a) => `Manobra em ${d}: ${a}.`, near: (a) => `Executar: ${a}.`,
  },
]

const ACTIONS: Record<Maneuver['kind'], string> = {
  start: 'siga em frente', straight: 'siga em frente', 'slight-right': 'mantenha-se à direita', right: 'vire à direita',
  'sharp-right': 'faça uma curva fechada à direita', uturn: 'faça o retorno', 'sharp-left': 'faça uma curva fechada à esquerda',
  left: 'vire à esquerda', 'slight-left': 'mantenha-se à esquerda', merge: 'entre na via', roundabout: 'entre na rotatória',
  'roundabout-exit': 'saia da rotatória', ferry: 'pegue a balsa', arrive: 'você chega ao destino',
}

export function action(m: Maneuver): string {
  let s = ACTIONS[m.kind]
  if (m.kind === 'roundabout' && m.exit) s += ` e pegue a ${m.exit}ª saída`
  if (m.street && m.kind !== 'arrive') s += m.kind === 'straight' ? ` por ${m.street}` : `, ${m.street}`
  return s
}

export function spokenDistance(m: number): string {
  if (m < 950) return `${Math.max(50, Math.round(m / 50) * 50)} metros`
  const km = Math.round(m / 100) / 10
  return `${km.toLocaleString('pt-BR')} ${km < 2 && km === 1 ? 'quilômetro' : 'quilômetros'}`
}

/** Decide quando falar: um aviso antecipado e outro em cima da manobra. */
export class Announcer {
  private far = new Set<Maneuver>()
  private near = new Set<Maneuver>()
  constructor(public copilot: Copilot) {}

  /** `rate` > 1 na simulação acelerada: avisa mais cedo e, de 4x em diante, só o aviso da curva. */
  next(p: Progress, speed: number, rate = 1): string | null {
    const v = Math.max(speed, 5) * Math.min(rate, 2)
    const nearAt = Math.max(30, v * 5), farAt = Math.max(150, v * 25)
    if (p.toNext <= nearAt && !this.near.has(p.next)) {
      this.near.add(p.next); this.far.add(p.next)
      return p.next.kind === 'arrive' ? null : this.copilot.near(action(p.next))
    }
    if (rate < 4 && p.toNext <= farAt && !this.far.has(p.next)) {
      this.far.add(p.next)
      return this.copilot.far(spokenDistance(p.toNext), action(p.next))
    }
    return null
  }
}
