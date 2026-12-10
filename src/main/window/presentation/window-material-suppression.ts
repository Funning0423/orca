import { nativeTheme, type BrowserWindow } from 'electron'
import {
  LIQUID_GLASS_BACKGROUND_CHANNEL,
  LIQUID_GLASS_WINDOW_INK_CHANNEL,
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
  let appliedBlurRadius = -1
  let backdropControllerActive = false
  let luminance = 1
  const contrast = createLiquidGlassContrastTracker()
  let windowInk: LiquidGlassSidebarInk | null = null

  const currentSurface = () => {
    const settings = settingsSource?.getSettings()
    const translucency = liquidGlassTranslucencyPreference(settings ?? {})
    const profile = resolveLiquidGlassSurfaceProfile(translucency)
    const themeDark = resolveThemeDark(settings?.theme)
    const leftAlpha = themeDark ? profile.leftAlphaDark : profile.leftAlphaLight
    return { settings, profile, themeDark, leftAlpha }
  }

  const recomputeInk = (): void => {
    const { themeDark, leftAlpha } = currentSurface()
    let ink: LiquidGlassSidebarInk | null = null
    if (glass) {
      ink = themeDark ? 'light' : contrast.consume(luminance, leftAlpha, false).ink
    } else {
      contrast.reset()
    }
    if (ink !== windowInk && !window.webContents.isDestroyed()) {
      windowInk = ink
      window.webContents.send(LIQUID_GLASS_WINDOW_INK_CHANNEL, ink)
    }
  }

  const handleLuma = (brightness: number): void => {
    if (
      window.isDestroyed() ||
      !glass ||
      !Number.isFinite(brightness) ||
      brightness < 0 ||
      brightness > 1
    ) {
      return
    }
    luminance = brightness
    recomputeInk()
  }

  const publish = (): void => {
    if (!window.webContents.isDestroyed()) {
      window.webContents.send(LIQUID_GLASS_BACKGROUND_CHANNEL, glass)
      window.webContents.send(LIQUID_GLASS_WINDOW_INK_CHANNEL, glass ? windowInk : null)
    }
  }

  const syncBackdropController = (nextGlass: boolean, blurRadius: number): void => {
    if (!nextGlass) {
      if (backdropControllerActive) {
        configureMacBackdropGlass(window, {
          enabled: false,
          blurRadius
        })
        backdropControllerActive = false
        appliedBlurRadius = -1
        luminance = 1
      }
      return
    }
    const needsCallback = !backdropControllerActive
    if (needsCallback || Math.abs(appliedBlurRadius - blurRadius) > 0.05) {
      backdropControllerActive = configureMacBackdropGlass(window, {
        enabled: true,
        blurRadius,
        onLuma: needsCallback ? handleLuma : undefined
      })
      if (backdropControllerActive) {
        appliedBlurRadius = blurRadius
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
    recomputeInk()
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
  const unsubscribe = settingsSource?.onSettingsChanged(sync)
  nativeTheme.on('updated', sync)
  window.on('focus', sync)
  window.webContents.on('dom-ready', publish)
  window.once('closed', () => {
    syncBackdropController(false, 12)
    unsubscribe?.()
    nativeTheme.removeListener('updated', sync)
    legacyBlurSuppression.delete(window)
  })
}

/** Keep the terminal's legacy background suppression independent of the shell preference. */
export function setWindowMaterialSuppressed(window: BrowserWindow, suppressed: boolean): void {
  legacyBlurSuppression.get(window)?.(suppressed)
}
