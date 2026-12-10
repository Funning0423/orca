import { ipcRenderer } from 'electron'
import {
  LIQUID_GLASS_BACKGROUND_ARGUMENT,
  LIQUID_GLASS_BACKGROUND_CHANNEL,
  LIQUID_GLASS_WINDOW_INK_CHANNEL
} from '../../shared/app-lifecycle/windows/window-material'

export function installLiquidGlassBackground(argv: readonly string[]): void {
  if (process.platform !== 'darwin') {
    return
  }
  let enabled = argv.includes(LIQUID_GLASS_BACKGROUND_ARGUMENT)
  let windowInk: 'dark' | 'light' | null = null
  const apply = (): void => {
    const root = typeof document === 'undefined' ? null : document.documentElement
    if (!root) {
      return
    }
    const set = (key: string, value: string | undefined): void => {
      if (root.dataset[key] === value) {
        return
      }
      if (value === undefined) {
        delete root.dataset[key]
      } else {
        root.dataset[key] = value
      }
    }
    set('liquidGlassBackground', enabled ? 'glass' : 'solid')
    set('liquidGlassWindowInk', enabled ? (windowInk ?? undefined) : undefined)
  }

  if (typeof ipcRenderer?.on === 'function') {
    ipcRenderer.on(LIQUID_GLASS_BACKGROUND_CHANNEL, (_event, value: unknown) => {
      enabled = value === true
      if (!enabled) {
        windowInk = null
      }
      apply()
    })
    ipcRenderer.on(LIQUID_GLASS_WINDOW_INK_CHANNEL, (_event, value: unknown) => {
      windowInk = value === 'dark' || value === 'light' ? value : null
      apply()
    })
  }

  if (typeof document !== 'undefined' && document.documentElement) {
    apply()
  } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('DOMContentLoaded', apply, { once: true })
  }
}
