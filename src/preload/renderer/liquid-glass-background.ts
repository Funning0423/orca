import { ipcRenderer } from 'electron'
import {
  LIQUID_GLASS_BACKGROUND_ARGUMENT,
  LIQUID_GLASS_BACKGROUND_CHANNEL
} from '../../shared/app-lifecycle/windows/window-material'

export function installLiquidGlassBackground(argv: readonly string[]): void {
  if (process.platform !== 'darwin') {
    return
  }
  let enabled = argv.includes(LIQUID_GLASS_BACKGROUND_ARGUMENT)
  const apply = (): void => {
    const root = typeof document === 'undefined' ? null : document.documentElement
    if (root) {
      root.dataset.liquidGlassBackground = enabled ? 'glass' : 'solid'
    }
  }
  if (typeof ipcRenderer?.on === 'function') {
    ipcRenderer.on(LIQUID_GLASS_BACKGROUND_CHANNEL, (_event, value: unknown) => {
      enabled = value === true
      apply()
    })
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    apply()
  } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('DOMContentLoaded', apply, { once: true })
  }
}
