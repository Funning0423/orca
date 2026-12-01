import { nativeTheme, type BrowserWindow } from 'electron'
import {
  LIQUID_GLASS_BACKGROUND_CHANNEL,
  resolveLiquidGlassBackground,
  type WindowMaterial
} from '../../../shared/app-lifecycle/windows/window-material'
import type { NativeSettingsProjection } from '../../core-desktop/native-settings-projection'
import {
  CLEAR_WINDOW_BACKGROUND,
  MAC_BLUR_VIBRANCY,
  MAC_LIQUID_GLASS_VIBRANCY
} from './window-material-options'

const legacyBlurSuppression = new WeakMap<BrowserWindow, (suppressed: boolean) => void>()

export function opaqueWindowBackground(): string {
  return nativeTheme.shouldUseDarkColors ? '#0a0a0a' : '#ffffff'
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
  const publish = (): void => {
    if (!window.webContents.isDestroyed()) {
      window.webContents.send(LIQUID_GLASS_BACKGROUND_CHANNEL, glass)
    }
  }
  const sync = (): void => {
    if (window.isDestroyed()) {
      return
    }
    const settings = settingsSource?.getSettings()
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
  }
  if (legacy === 'blur') {
    legacyBlurSuppression.set(window, (suppressed) => {
      legacySuppressed = suppressed
      sync()
    })
  }
  const unsubscribe = settingsSource?.onSettingsChanged(sync)
  nativeTheme.on('updated', sync)
  window.on('focus', sync)
  window.webContents.on('dom-ready', publish)
  window.once('closed', () => {
    unsubscribe?.()
    nativeTheme.removeListener('updated', sync)
    legacyBlurSuppression.delete(window)
  })
}

/** Keep the terminal's legacy background suppression independent of the shell preference. */
export function setWindowMaterialSuppressed(window: BrowserWindow, suppressed: boolean): void {
  legacyBlurSuppression.get(window)?.(suppressed)
}
