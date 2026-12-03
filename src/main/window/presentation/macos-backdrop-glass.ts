import type { MacWindowButtonRail } from '../../../shared/window/macos-window-button-rail'
import { app, type BrowserWindow } from 'electron'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const requireNative = createRequire(import.meta.url)

type ConfigureBackdropFn = (
  windowHandle: Buffer,
  enabled: boolean,
  blurRadius: number,
  sampleWidth: number,
  onLuma?: (brightness: number, zone: number) => void
) => boolean

let cachedFn: ConfigureBackdropFn | null | undefined

function loadConfigureBackdrop(): ConfigureBackdropFn | null {
  if (cachedFn !== undefined) {
    return cachedFn
  }
  if (process.platform !== 'darwin') {
    cachedFn = null
    return null
  }
  try {
    const addon: unknown = requireNative(
      join(
        app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'out/native'),
        'orca_backdrop_glass.node'
      )
    )
    if (
      typeof addon === 'object' &&
      addon !== null &&
      'configureBackdrop' in addon &&
      typeof addon.configureBackdrop === 'function'
    ) {
      const fn = addon.configureBackdrop
      cachedFn = (windowHandle, enabled, blurRadius, sampleWidth, onLuma) =>
        fn(windowHandle, enabled, blurRadius, sampleWidth, onLuma) === true
      return cachedFn
    }
  } catch (error) {
    console.warn('[window-material] Could not load macOS backdrop glass addon:', error)
  }
  cachedFn = null
  return null
}

export type MacBackdropGlassOptions = {
  enabled: boolean
  blurRadius: number
  sampleWidth: number
  onLuma?: (brightness: number, zone: number) => void
}

export function configureMacBackdropGlass(
  window: BrowserWindow,
  options: MacBackdropGlassOptions
): boolean {
  if (process.platform !== 'darwin' || window.isDestroyed()) {
    return false
  }
  const configure = loadConfigureBackdrop()
  if (!configure) {
    return false
  }
  try {
    return configure(
      window.getNativeWindowHandle(),
      options.enabled,
      options.blurRadius,
      options.sampleWidth,
      options.onLuma
    )
  } catch (error) {
    console.warn('[window-material] Could not configure macOS backdrop glass:', error)
    return false
  }
}

let configureButtonRail:
  | ((
      handle: Buffer,
      state: number,
      zoom: number,
      x: number,
      y: number,
      lightInk: boolean,
      animate: boolean,
      titleX: number,
      titleY: number
    ) => boolean)
  | null
  | undefined

export function configureMacWindowButtonRail(
  window: BrowserWindow,
  rail: MacWindowButtonRail | undefined,
  zoom: number,
  titleX: number,
  titleY: number
): boolean {
  if (configureButtonRail === undefined) {
    configureButtonRail = null
    try {
      const addon: unknown = requireNative(
        join(
          app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'out/native'),
          'orca_backdrop_glass.node'
        )
      )
      if (
        addon &&
        typeof addon === 'object' &&
        'configureWindowButtonRail' in addon &&
        typeof addon.configureWindowButtonRail === 'function'
      ) {
        const layout = addon.configureWindowButtonRail
        configureButtonRail = (handle, state, factor, x, y, lightInk, animate, titleX, titleY) =>
          layout(handle, state, factor, x, y, lightInk, animate, titleX, titleY) === true
      }
    } catch (error) {
      console.warn('[window-material] Could not load the native window button layout:', error)
    }
  }
  return (
    configureButtonRail?.(
      window.getNativeWindowHandle(),
      rail ? (rail.collapsed ? 1 : 0) : -1,
      zoom,
      rail?.x ?? 0,
      rail?.y ?? 0,
      rail?.lightInk ?? false,
      rail?.animate ?? false,
      titleX,
      titleY
    ) ?? false
  )
}
