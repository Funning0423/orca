import { ipcMain, nativeTheme, type BrowserWindow, type IpcMainEvent } from 'electron'
import {
  LIQUID_GLASS_BACKGROUND_CHANNEL,
  LIQUID_GLASS_FOOTER_INK_CHANNEL,
  LIQUID_GLASS_HEADER_INK_CHANNEL,
  LIQUID_GLASS_SEARCH_INK_CHANNEL,
  LIQUID_GLASS_TABS_INK_CHANNEL,
  LIQUID_GLASS_SIDEBAR_INK_CHANNEL,
  LIQUID_GLASS_SIDEBAR_WIDTH_CHANNEL,
  liquidGlassTranslucencyPreference,
  resolveLiquidGlassBackground,
  type WindowMaterial
} from '../../../shared/app-lifecycle/windows/window-material'
import {
  createLiquidGlassContrastTracker,
  resolveLiquidGlassSurfaceProfile,
  type LiquidGlassSidebarInk
} from '../../../shared/app-lifecycle/windows/liquid-glass-contrast'
import type { NativeSettingsProjection } from '../../core-desktop/native-settings-projection'
import { configureMacBackdropGlass } from './macos-backdrop-glass'
import {
  CLEAR_WINDOW_BACKGROUND,
  MAC_BLUR_VIBRANCY,
  MAC_LIQUID_GLASS_VIBRANCY
} from './window-material-options'

const legacyBlurSuppression = new WeakMap<BrowserWindow, (suppressed: boolean) => void>()
const DEFAULT_SIDEBAR_SAMPLE_WIDTH = 260

export function opaqueWindowBackground(): string {
  return nativeTheme.shouldUseDarkColors ? '#0a0a0a' : '#ffffff'
}

function resolveThemeDark(theme: string | undefined): boolean {
  if (theme === 'dark') {
    return true
  }
  if (theme === 'light') {
    return false
  }
  return nativeTheme.shouldUseDarkColors
}

export function installMainWindowMaterial(
  window: BrowserWindow,
  settingsSource: NativeSettingsProjection | null,
  legacy: WindowMaterial,
  initialGlass: boolean
): void {
  if (process.platform !== 'darwin') {
    return
  }
  let glass = initialGlass
  let activeVibrancy: typeof MAC_LIQUID_GLASS_VIBRANCY | typeof MAC_BLUR_VIBRANCY | null =
    initialGlass ? MAC_LIQUID_GLASS_VIBRANCY : legacy === 'blur' ? MAC_BLUR_VIBRANCY : null
  let background =
    initialGlass || legacy !== 'off' ? CLEAR_WINDOW_BACKGROUND : opaqueWindowBackground()
  let legacySuppressed = false
  let sampleWidth = DEFAULT_SIDEBAR_SAMPLE_WIDTH
  let appliedBlurRadius = -1
  let appliedSampleWidth = -1
  let backdropControllerActive = false
  // Keep this order in step with the backdrop addon's sampled regions.
  const zones = [
    LIQUID_GLASS_SIDEBAR_INK_CHANNEL,
    LIQUID_GLASS_FOOTER_INK_CHANNEL,
    LIQUID_GLASS_HEADER_INK_CHANNEL,
    LIQUID_GLASS_SEARCH_INK_CHANNEL,
    LIQUID_GLASS_TABS_INK_CHANNEL
  ].map(
    (
      channel
    ): {
      channel: string
      tracker: ReturnType<typeof createLiquidGlassContrastTracker>
      brightness: number | null
      ink: LiquidGlassSidebarInk | null
    } => ({
      channel,
      tracker: createLiquidGlassContrastTracker(),
      brightness: null,
      ink: null
    })
  )

  const currentSurface = () => {
    const settings = settingsSource?.getSettings()
    const translucency = liquidGlassTranslucencyPreference(settings ?? {})
    const profile = resolveLiquidGlassSurfaceProfile(translucency)
    const themeDark = resolveThemeDark(settings?.theme)
    const leftAlpha = themeDark ? profile.leftAlphaDark : profile.leftAlphaLight
    return { settings, profile, themeDark, leftAlpha }
  }

  const publishZoneInk = (
    zone: (typeof zones)[number],
    ink: LiquidGlassSidebarInk | null
  ): void => {
    zone.ink = ink
    if (!window.webContents.isDestroyed()) {
      window.webContents.send(zone.channel, ink)
    }
  }

  const recomputeInks = (): void => {
    const { leftAlpha, themeDark } = currentSurface()
    for (const zone of zones) {
      if (!glass) {
        if (zone.ink !== null) {
          zone.tracker.reset()
          publishZoneInk(zone, null)
        }
      } else if (zone.brightness !== null) {
        const directBackdrop =
          zone.channel === LIQUID_GLASS_HEADER_INK_CHANNEL ||
          zone.channel === LIQUID_GLASS_TABS_INK_CHANNEL
        const { ink, changed } = zone.tracker.consume(
          zone.brightness,
          directBackdrop ? 0 : leftAlpha,
          themeDark
        )
        if (changed || zone.ink !== ink) {
          publishZoneInk(zone, ink)
        }
      }
    }
  }

  const handleLuma = (brightness: number, zoneIndex = 0): void => {
    const zone = zones[zoneIndex]
    if (
      !zone ||
      window.isDestroyed() ||
      !glass ||
      !Number.isFinite(brightness) ||
      brightness < 0 ||
      brightness > 1
    ) {
      return
    }
    zone.brightness = brightness
    recomputeInks()
  }

  const publish = (): void => {
    if (!window.webContents.isDestroyed()) {
      window.webContents.send(LIQUID_GLASS_BACKGROUND_CHANNEL, glass)
      for (const zone of zones) {
        window.webContents.send(zone.channel, glass ? zone.ink : null)
      }
    }
  }

  const syncBackdropController = (nextGlass: boolean, blurRadius: number): void => {
    if (!nextGlass) {
      if (backdropControllerActive) {
        configureMacBackdropGlass(window, {
          enabled: false,
          blurRadius,
          sampleWidth
        })
        backdropControllerActive = false
        appliedBlurRadius = -1
        appliedSampleWidth = -1
        for (const zone of zones) {
          zone.brightness = null
        }
      }
      return
    }
    const needsCallback = !backdropControllerActive
    if (
      needsCallback ||
      Math.abs(appliedBlurRadius - blurRadius) > 0.05 ||
      Math.abs(appliedSampleWidth - sampleWidth) > 2
    ) {
      backdropControllerActive = configureMacBackdropGlass(window, {
        enabled: true,
        blurRadius,
        sampleWidth,
        onLuma: needsCallback ? handleLuma : undefined
      })
      if (backdropControllerActive) {
        appliedBlurRadius = blurRadius
        appliedSampleWidth = sampleWidth
      }
    }
  }

  const sync = (): void => {
    if (window.isDestroyed()) {
      return
    }
    const { settings, profile } = currentSurface()
    const reduced = nativeTheme.prefersReducedTransparency || settings?.reduceVisualEffects === true
    const nextGlass = resolveLiquidGlassBackground(settings, process.platform, reduced, legacy)
    const nextVibrancy = nextGlass
      ? MAC_LIQUID_GLASS_VIBRANCY
      : !reduced && legacy === 'blur' && !legacySuppressed
        ? MAC_BLUR_VIBRANCY
        : null
    const nextBackground =
      nextVibrancy !== null || (!reduced && legacy !== 'off')
        ? CLEAR_WINDOW_BACKGROUND
        : opaqueWindowBackground()
    if (!nextGlass) {
      syncBackdropController(false, profile.nativeBlurRadius)
    }
    if (nextBackground !== background) {
      window.setBackgroundColor(nextBackground)
      background = nextBackground
    }
    if (nextVibrancy !== activeVibrancy) {
      window.setVibrancy(nextVibrancy)
      activeVibrancy = nextVibrancy
    }
    if (nextGlass !== glass) {
      glass = nextGlass
      publish()
    }
    if (nextGlass) {
      syncBackdropController(true, profile.nativeBlurRadius)
    }
    recomputeInks()
  }

  const handleSidebarWidth = (event: IpcMainEvent, width: unknown): void => {
    if (window.isDestroyed() || event.sender !== window.webContents) {
      return
    }
    if (typeof width !== 'number' || !Number.isFinite(width) || width < 80 || width > 800) {
      return
    }
    const rounded = Math.round(width)
    if (Math.abs(rounded - sampleWidth) <= 2) {
      return
    }
    sampleWidth = rounded
    if (glass) {
      const { profile } = currentSurface()
      syncBackdropController(true, profile.nativeBlurRadius)
    }
  }

  if (legacy === 'blur') {
    legacyBlurSuppression.set(window, (suppressed) => {
      legacySuppressed = suppressed
      sync()
    })
  }
  if (initialGlass) {
    const { profile } = currentSurface()
    syncBackdropController(true, profile.nativeBlurRadius)
  }
  ipcMain.on(LIQUID_GLASS_SIDEBAR_WIDTH_CHANNEL, handleSidebarWidth)
  const unsubscribe = settingsSource?.onSettingsChanged(sync)
  nativeTheme.on('updated', sync)
  window.on('focus', sync)
  window.webContents.on('dom-ready', publish)
  window.once('closed', () => {
    syncBackdropController(false, 12)
    ipcMain.removeListener(LIQUID_GLASS_SIDEBAR_WIDTH_CHANNEL, handleSidebarWidth)
    unsubscribe?.()
    nativeTheme.removeListener('updated', sync)
    legacyBlurSuppression.delete(window)
  })
}

/** Keep the terminal's legacy background suppression independent of the shell preference. */
export function setWindowMaterialSuppressed(window: BrowserWindow, suppressed: boolean): void {
  legacyBlurSuppression.get(window)?.(suppressed)
}
