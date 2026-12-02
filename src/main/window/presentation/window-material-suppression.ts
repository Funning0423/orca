import { ipcMain, nativeTheme, type BrowserWindow, type IpcMainEvent } from 'electron'
import {
  LIQUID_GLASS_BACKGROUND_CHANNEL,
  LIQUID_GLASS_FOOTER_INK_CHANNEL,
  LIQUID_GLASS_HEADER_INK_CHANNEL,
  LIQUID_GLASS_SEARCH_INK_CHANNEL,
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
  let lastSidebarBrightness: number | null = null
  let lastFooterBrightness: number | null = null
  let lastHeaderBrightness: number | null = null
  let lastSearchBrightness: number | null = null
  let publishedSidebarInk: LiquidGlassSidebarInk | null = null
  let publishedFooterInk: LiquidGlassSidebarInk | null = null
  let publishedHeaderInk: LiquidGlassSidebarInk | null = null
  let publishedSearchInk: LiquidGlassSidebarInk | null = null
  let appliedBlurRadius = -1
  let appliedSampleWidth = -1
  let backdropControllerActive = false
  const sidebarTracker = createLiquidGlassContrastTracker()
  const footerTracker = createLiquidGlassContrastTracker()
  const headerTracker = createLiquidGlassContrastTracker()
  const searchTracker = createLiquidGlassContrastTracker()

  const currentSurface = () => {
    const settings = settingsSource?.getSettings()
    const translucency = liquidGlassTranslucencyPreference(settings ?? {})
    const profile = resolveLiquidGlassSurfaceProfile(translucency)
    const themeDark = resolveThemeDark(settings?.theme)
    const leftAlpha = themeDark ? profile.leftAlphaDark : profile.leftAlphaLight
    return { settings, profile, themeDark, leftAlpha }
  }

  const publishZoneInk = (
    channel:
      | typeof LIQUID_GLASS_SIDEBAR_INK_CHANNEL
      | typeof LIQUID_GLASS_FOOTER_INK_CHANNEL
      | typeof LIQUID_GLASS_HEADER_INK_CHANNEL
      | typeof LIQUID_GLASS_SEARCH_INK_CHANNEL,
    ink: LiquidGlassSidebarInk | null
  ): void => {
    if (channel === LIQUID_GLASS_SIDEBAR_INK_CHANNEL) {
      publishedSidebarInk = ink
    } else if (channel === LIQUID_GLASS_FOOTER_INK_CHANNEL) {
      publishedFooterInk = ink
    } else if (channel === LIQUID_GLASS_HEADER_INK_CHANNEL) {
      publishedHeaderInk = ink
    } else {
      publishedSearchInk = ink
    }
    if (!window.webContents.isDestroyed()) {
      window.webContents.send(channel, ink)
    }
  }

  const recomputeInks = (forcePublish = false): void => {
    if (!glass) {
      if (publishedSidebarInk !== null || forcePublish) {
        sidebarTracker.reset()
        publishZoneInk(LIQUID_GLASS_SIDEBAR_INK_CHANNEL, null)
      }
      if (publishedFooterInk !== null || forcePublish) {
        footerTracker.reset()
        publishZoneInk(LIQUID_GLASS_FOOTER_INK_CHANNEL, null)
      }
      if (publishedHeaderInk !== null || forcePublish) {
        headerTracker.reset()
        publishZoneInk(LIQUID_GLASS_HEADER_INK_CHANNEL, null)
      }
      if (publishedSearchInk !== null || forcePublish) {
        searchTracker.reset()
        publishZoneInk(LIQUID_GLASS_SEARCH_INK_CHANNEL, null)
      }
      return
    }
    const { leftAlpha, themeDark } = currentSurface()
    if (lastSidebarBrightness !== null) {
      const { ink, changed } = sidebarTracker.consume(lastSidebarBrightness, leftAlpha, themeDark)
      if (changed || publishedSidebarInk !== ink || forcePublish) {
        publishZoneInk(LIQUID_GLASS_SIDEBAR_INK_CHANNEL, ink)
      }
    }
    if (lastFooterBrightness !== null) {
      const { ink, changed } = footerTracker.consume(lastFooterBrightness, leftAlpha, themeDark)
      if (changed || publishedFooterInk !== ink || forcePublish) {
        publishZoneInk(LIQUID_GLASS_FOOTER_INK_CHANNEL, ink)
      }
    }
    if (lastHeaderBrightness !== null) {
      // Titlebar icons sit directly on raw transparent glass (no veil), so evaluate pure desktop luma.
      const { ink, changed } = headerTracker.consume(lastHeaderBrightness, 0, themeDark)
      if (changed || publishedHeaderInk !== ink || forcePublish) {
        publishZoneInk(LIQUID_GLASS_HEADER_INK_CHANNEL, ink)
      }
    }
    if (lastSearchBrightness !== null) {
      const { ink, changed } = searchTracker.consume(lastSearchBrightness, leftAlpha, themeDark)
      if (changed || publishedSearchInk !== ink || forcePublish) {
        publishZoneInk(LIQUID_GLASS_SEARCH_INK_CHANNEL, ink)
      }
    }
  }

  const handleLuma = (brightness: number, zone = 0): void => {
    if (window.isDestroyed() || !glass) {
      return
    }
    if (!Number.isFinite(brightness) || brightness < 0 || brightness > 1) {
      return
    }
    if (zone === 1) {
      lastFooterBrightness = brightness
    } else if (zone === 2) {
      lastHeaderBrightness = brightness
    } else if (zone === 3) {
      lastSearchBrightness = brightness
    } else {
      lastSidebarBrightness = brightness
    }
    recomputeInks()
  }

  const publish = (): void => {
    if (!window.webContents.isDestroyed()) {
      window.webContents.send(LIQUID_GLASS_BACKGROUND_CHANNEL, glass)
      window.webContents.send(LIQUID_GLASS_SIDEBAR_INK_CHANNEL, glass ? publishedSidebarInk : null)
      window.webContents.send(LIQUID_GLASS_FOOTER_INK_CHANNEL, glass ? publishedFooterInk : null)
      window.webContents.send(LIQUID_GLASS_HEADER_INK_CHANNEL, glass ? publishedHeaderInk : null)
      window.webContents.send(LIQUID_GLASS_SEARCH_INK_CHANNEL, glass ? publishedSearchInk : null)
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
        lastSidebarBrightness = null
        lastFooterBrightness = null
        lastHeaderBrightness = null
        lastSearchBrightness = null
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
