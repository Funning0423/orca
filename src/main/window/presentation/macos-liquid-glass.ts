import { app, type BrowserWindow } from 'electron'
import { createRequire } from 'node:module'
import { join } from 'node:path'

type LiquidGlassAddon = {
  isSupported: () => boolean
  setWindowLiquidGlass: (handle: Buffer, enabled: boolean) => boolean
}

const requireNative = createRequire(import.meta.url)
let cachedAddon: LiquidGlassAddon | null | undefined

function isLiquidGlassAddon(value: unknown): value is LiquidGlassAddon {
  return (
    typeof value === 'object' &&
    value !== null &&
    'isSupported' in value &&
    typeof value.isSupported === 'function' &&
    'setWindowLiquidGlass' in value &&
    typeof value.setWindowLiquidGlass === 'function'
  )
}

function loadAddon(): LiquidGlassAddon | null {
  if (process.platform !== 'darwin') {
    return null
  }
  if (cachedAddon !== undefined) {
    return cachedAddon
  }
  try {
    const loaded: unknown = requireNative(
      join(
        app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'out/native'),
        'orca_liquid_glass.node'
      )
    )
    if (isLiquidGlassAddon(loaded)) {
      cachedAddon = loaded
      return cachedAddon
    }
  } catch (error) {
    console.warn('[window-material] Could not load macOS liquid glass addon:', error)
  }
  cachedAddon = null
  return null
}

/** True when AppKit provides macOS 26+ NSGlassEffectView on this host. */
export function isMacLiquidGlassSupported(): boolean {
  const addon = loadAddon()
  return addon ? addon.isSupported() === true : false
}

/** Attaches or removes a clear NSGlassEffectView behind the Electron WebContentsView. */
export function setMacWindowLiquidGlass(window: BrowserWindow, enabled: boolean): boolean {
  if (process.platform !== 'darwin' || window.isDestroyed()) {
    return false
  }
  const addon = loadAddon()
  if (!addon) {
    return false
  }
  try {
    return addon.setWindowLiquidGlass(window.getNativeWindowHandle(), enabled) === true
  } catch (error) {
    console.warn('[window-material] Failed to apply macOS liquid glass:', error)
    return false
  }
}
