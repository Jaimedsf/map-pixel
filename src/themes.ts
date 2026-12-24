import type { Texture } from './art/textures'
import type { Badge } from './art/badges'

type Fill = string | Texture

export interface Theme {
  id: string
  name: string
  blurb: string
  dark: boolean
  font: { map: string; size: number; upper?: boolean }
  land: Fill
  grass: Fill
  wood: Fill
  sand: Fill
  water: Fill
  buildings: Fill[]
  buildingLine: string
  road: { path: string; minor: string; major: string; highway: string; casing: string; rail: string; arrow: string }
  label: { text: string; halo: string; place: string; water: string }
  route: { line: string; casing: string; dotted?: boolean }
  icons: 'pixel' | Badge
  iconOutline: string
  pointer: { shape: 'block' | 'ship' | 'arrow'; fill: string; stroke: string }
  ui: { bg: string; fg: string; muted: string; accent: string; onAccent: string; line: string; radius: string }
  overlay?: 'scan'
}

const noise = (colors: string[], seed: number, blotch = 2): Texture => ({ kind: 'noise', colors, seed, blotch })
const badge = (shape: Badge['shape'], bg: string, fg: string, ring: string): Badge => ({ shape, bg, fg, ring })

export const THEMES: Theme[] = [
  {
    id: 'pixel', name: 'Pixel', blurb: 'Blocos, grama e tijolo', dark: true,
    font: { map: 'Mapa Pixel', size: 15 },
    land: noise(['#c9c8c4', '#d2d1cd', '#d9d8d4', '#d5d4d0'], 3),
    grass: noise(['#5d9138', '#669c3f', '#6fa646', '#79b04e'], 7),
    wood: noise(['#3a6b2b', '#437631', '#4b8037', '#548a3d'], 11),
    sand: noise(['#dcc98f', '#e4d39c', '#ebdca9'], 5),
    water: noise(['#3b46b8', '#424fc6', '#4a59d2', '#5565dc'], 13),
    buildings: [
      { kind: 'brick', colors: ['#858585', '#989898', '#5e5e60'], seed: 1 },
      { kind: 'plank', colors: ['#b3894e', '#c39a5c', '#80602f'], seed: 2 },
      { kind: 'brick', colors: ['#747479', '#87878c', '#515156'], seed: 4 },
      { kind: 'brick', colors: ['#a8604a', '#b97058', '#75402f'], seed: 6 },
    ],
    buildingLine: '#4a4640',
    road: { path: '#b5ab93', minor: '#8f8f8f', major: '#7d7d80', highway: '#6b6b70', casing: '#5a5a5c', rail: '#6e4a2a', arrow: '#e8e8e8' },
    label: { text: '#ffffff', halo: '#26222e', place: '#ffffff', water: '#dfe6ff' },
    route: { line: '#3f8cff', casing: '#173f94' },
    icons: 'pixel', iconOutline: '#241f2b',
    pointer: { shape: 'block', fill: '#fff', stroke: '#000' },
    ui: { bg: '#262a25', fg: '#f4f5ee', muted: '#a9b0a2', accent: '#8bd450', onAccent: '#16210d', line: '#6d7567', radius: '0px' },
  },
  {
    id: 'quadrinhos', name: 'Quadrinhos', blurb: 'Tinta, papel e cor', dark: false,
    font: { map: 'Mapa Comic', size: 12.5 },
    land: '#fdf3dc', grass: { kind: 'hatch', colors: ['#9cc49a', '#8ab58a'] }, wood: { kind: 'dots', colors: ['#82b286', '#5f9468'] },
    sand: { kind: 'dots', colors: ['#f3dda4', '#d9b96f'] }, water: '#3f88c5',
    buildings: ['#e9c46a', '#e0986f', '#8fb8c9', '#a9c09a', '#d9826b', '#f0dfae'], buildingLine: '#2b3440',
    road: { path: '#e6d3a8', minor: '#ffffff', major: '#ffffff', highway: '#ffe9a8', casing: '#2b3440', rail: '#2b3440', arrow: '#8a8f98' },
    label: { text: '#1d2530', halo: '#fffaf0', place: '#1d2530', water: '#ffffff' },
    route: { line: '#e23d28', casing: '#1d2530' },
    icons: { shape: 'square', fg: '#ffffff', ring: '#2b3440', fallback: '#5b7db1', bg: { food: '#ef8a3a', cafe: '#b0713f', bar: '#c4568f', bed: '#8a6fd1', bag: '#dba12e', cart: '#dba12e', tree: '#4f9a5b', hospital: '#dc4a45', pharmacy: '#2f9c86', theatre: '#c764b4', ball: '#3f9d63', pin: '#e23d28' } },
    iconOutline: '#2b3440',
    pointer: { shape: 'arrow', fill: '#e23d28', stroke: '#1d2530' },
    ui: { bg: '#fdf6e3', fg: '#1d2530', muted: '#6a6f76', accent: '#c93420', onAccent: '#ffffff', line: '#1d2530', radius: '10px' },
  },
  {
    id: 'devastada', name: 'Terra Devastada', blurb: 'Terminal de sobrevivente', dark: true,
    font: { map: 'Mapa Terminal', size: 11.5, upper: true },
    land: { kind: 'scan', colors: ['#0a1d0d', '#0c2310'] }, grass: '#0f2c14', wood: { kind: 'dots', colors: ['#0f2c14', '#1c5427'] },
    sand: '#122a12', water: { kind: 'hatch', colors: ['#07140a', '#164a22'] },
    buildings: ['#0f3015', '#12381a'], buildingLine: '#1d5c2a',
    road: { path: '#1c5427', minor: '#23702f', major: '#2f9440', highway: '#3cb852', casing: '#07140a', rail: '#1f6a2c', arrow: '#0a1d0d' },
    label: { text: '#5cf277', halo: '#07140a', place: '#a6ffb5', water: '#3cb852' },
    route: { line: '#d6ff6b', casing: '#07140a' },
    icons: badge('bare', '', '#5cf277', ''), iconOutline: '#07140a',
    pointer: { shape: 'arrow', fill: '#d6ff6b', stroke: '#07140a' },
    ui: { bg: '#07140a', fg: '#7dff94', muted: '#46a859', accent: '#5cf277', onAccent: '#07140a', line: '#2f9440', radius: '2px' },
    overlay: 'scan',
  },
  {
    id: 'velocidade', name: 'Velocidade', blurb: 'Corrida noturna', dark: true,
    font: { map: 'Mapa Corrida', size: 12.5, upper: true },
    land: '#1d0b33', grass: '#241146', wood: '#28134d', sand: '#2b1748', water: '#0e0620',
    buildings: ['#26103f', '#2b1348'], buildingLine: '#3b1d60',
    road: { path: '#5b4a78', minor: '#9d92b3', major: '#c4bcd3', highway: '#f0ebf7', casing: '#12061f', rail: '#6d3fa8', arrow: '#1d0b33' },
    label: { text: '#ffffff', halo: '#160726', place: '#ffffff', water: '#9a7bd6' },
    route: { line: '#ff3fb4', casing: '#5c0d43' },
    icons: badge('diamond', '#160726', '#ffe14a', '#ffe14a'), iconOutline: '#160726',
    pointer: { shape: 'arrow', fill: '#ffe14a', stroke: '#160726' },
    ui: { bg: '#180829', fg: '#ffffff', muted: '#b39fd0', accent: '#ffe14a', onAccent: '#180829', line: '#6d3fa8', radius: '14px' },
  },
  {
    id: 'arcade', name: 'Arcade', blurb: 'Nave, estrelas e fichas', dark: true,
    font: { map: 'Mapa Arcade', size: 15 },
    land: { kind: 'grid', colors: ['#0b0e26', '#10143a'] }, grass: '#0d1a3a', wood: '#0e2046', sand: '#141a44',
    water: noise(['#2a3fc4', '#3049d6', '#3853e6'], 21, 4),
    buildings: ['#11163a', '#141a44'], buildingLine: '#28348a',
    road: { path: '#141a44', minor: '#03040c', major: '#03040c', highway: '#03040c', casing: '#4a68ff', rail: '#8a4ad6', arrow: '#4a68ff' },
    label: { text: '#ffffff', halo: '#070922', place: '#7de8ff', water: '#ffffff' },
    route: { line: '#ffe76b', casing: '#ffe76b', dotted: true },
    icons: 'pixel', iconOutline: '#05061a',
    pointer: { shape: 'ship', fill: '#fff', stroke: '#05061a' },
    ui: { bg: '#0d1130', fg: '#ffffff', muted: '#98a5e6', accent: '#6fe9ff', onAccent: '#07102e', line: '#4a68ff', radius: '4px' },
  },
  {
    id: 'cyber', name: 'Cidade Cyber', blurb: 'Vermelho, ciano e neon', dark: true,
    font: { map: 'Mapa Corrida', size: 12.5, upper: true },
    land: '#a3173f', grass: '#8d1138', wood: '#7c0e31', sand: '#b02a4c', water: '#1a0612',
    buildings: ['#1f0815', '#3a0c20', '#1f0815', '#6b1230'], buildingLine: '#1f0815',
    road: { path: '#2e6d75', minor: '#357f88', major: '#45a7b0', highway: '#66e3e8', casing: '#1a0612', rail: '#ffcf4a', arrow: '#1a0612' },
    label: { text: '#ffffff', halo: '#1a0612', place: '#8ff6f7', water: '#66e3e8' },
    route: { line: '#fff04a', casing: '#1a0612' },
    icons: badge('circle', '#1a0612', '#8ff6f7', '#8ff6f7'), iconOutline: '#1a0612',
    pointer: { shape: 'arrow', fill: '#8ff6f7', stroke: '#1a0612' },
    ui: { bg: '#1a0612', fg: '#eafeff', muted: '#d58ba2', accent: '#66e3e8', onAccent: '#14040d', line: '#c4254f', radius: '3px' },
  },
]

export const themeById = (id: string | null) => THEMES.find((t) => t.id === id) ?? THEMES[0]
