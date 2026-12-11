import type { MacWindowButtonRail } from '../../../shared/window/macos-window-button-rail'
import { app, type BrowserWindow } from 'electron'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const requireNative = createRequire(import.meta.url)

type ConfigureBackdropFn = (
  windowHandle: Buffer,
  enabled: boolean,
  blurRadius: number,
  onLuma?: (brightness: number) => void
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
      cachedFn = (windowHandle, enabled, blurRadius, onLuma) =>
        fn(windowHandle, enabled, blurRadius, onLuma) === true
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
  onLuma?: (brightness: number) => void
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

let windowButtonHeight: ((handle: Buffer) => number) | undefined

export function positionMacWindowButtons(
  window: BrowserWindow,
  rail: MacWindowButtonRail | undefined,
  zoom: number,
  titleX: number,
  centerY: number,
  fallbackRadius: number
): void {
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
        if ('windowButtonHeight' in addon && typeof addon.windowButtonHeight === 'function') {
          const height = addon.windowButtonHeight
          windowButtonHeight = (handle) => Number(height(handle))
        }
      }
    } catch (error) {
      console.warn('[window-material] Could not load the native window button layout:', error)
    }
  }
  const handle = window.getNativeWindowHandle()
  const radius = (windowButtonHeight?.(handle) ?? 0) / 2 || fallbackRadius
  const titleY = Math.round(centerY - radius)
  const applied = configureButtonRail?.(
    handle,
    rail ? (rail.collapsed ? 1 : 0) : -1,
    zoom,
    rail?.x ?? 0,
    rail?.y ?? 0,
    rail?.lightInk ?? false,
    rail?.animate ?? false,
    titleX,
    titleY
  )
  if (!applied) {
    window.setWindowButtonPosition({ x: titleX, y: titleY })
  }
}
