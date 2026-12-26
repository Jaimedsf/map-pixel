import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

interface Position { lon: number; lat: number; accuracy: number; speed?: number; heading?: number }
interface DevicePlugin {
  startLocation(): Promise<void>
  stopLocation(): Promise<void>
  startHeading(): Promise<void>
  setTrip(o: { on: boolean; real: boolean }): Promise<void>
  speak(o: { text: string; pitch: number; rate: number; wait: boolean }): Promise<{ voice: string }>
  hush(): Promise<void>
  car(o: { kind: string } & Record<string, unknown>): Promise<void>
  addListener(e: 'location', fn: (p: Position) => void): Promise<PluginListenerHandle>
  addListener(e: 'locationError', fn: (e: { denied: boolean }) => void): Promise<PluginListenerHandle>
  addListener(e: 'heading', fn: (h: { deg: number }) => void): Promise<PluginListenerHandle>
  addListener(e: 'quiet', fn: () => void): Promise<PluginListenerHandle>
  addListener(e: 'car', fn: (c: { on: boolean }) => void): Promise<PluginListenerHandle>
  addListener(e: 'carEnd' | 'carVoice' | 'carList', fn: () => void): Promise<PluginListenerHandle>
  addListener(e: 'carGo', fn: (g: { index: number }) => void): Promise<PluginListenerHandle>
}

/** Parte nativa do app de iPhone: ios/App/App/DevicePlugin.swift. */
export const Device = registerPlugin<DevicePlugin>('Device')
