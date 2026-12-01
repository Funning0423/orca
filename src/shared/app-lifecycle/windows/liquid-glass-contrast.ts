export type LiquidGlassSidebarInk = 'dark' | 'light'

export type LiquidGlassSurfaceProfile = {
  nativeBlurRadius: number
  leftAlphaLight: number
  leftAlphaDark: number
  stageMixLight: number
  stageMixDark: number
  rightSidebarAlphaLight: number
  rightSidebarAlphaDark: number
  cssBlurPx: number
}

const DARK_INK_THRESHOLD = 0.6
const LIGHT_INK_THRESHOLD = 0.4
const INITIAL_INK_THRESHOLD = 0.5
const LIGHT_VEIL_LUMINANCE = 1
const DARK_VEIL_LUMINANCE = 0.06

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0.7
  }
  return Math.min(1, Math.max(0, value))
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/**
 * Maps user-chosen translucency (0 = frosted veil, 1 = crystal-clear glass) to both
 * the native macOS CABackdropLayer blur radius and the renderer CSS surface tokens.
 */
export function resolveLiquidGlassSurfaceProfile(translucency: number): LiquidGlassSurfaceProfile {
  const t = clamp01(translucency)
  const frost = 1 - t
  const frostCurve = frost * frost
  return {
    // Lower radius lets the live desktop breathe cleanly through the tint-free backdrop.
    nativeBlurRadius: roundTo(5 + frost * 25, 1),
    leftAlphaLight: roundTo(0.02 + frostCurve * 0.66, 3),
    leftAlphaDark: roundTo(0.04 + frostCurve * 0.64, 3),
    stageMixLight: Math.round(56 + frost * 34),
    stageMixDark: Math.round(52 + frost * 36),
    rightSidebarAlphaLight: roundTo(0.34 + frost * 0.46, 3),
    rightSidebarAlphaDark: roundTo(0.38 + frost * 0.44, 3),
    cssBlurPx: Math.round(8 + frost * 20)
  }
}

/**
 * Blends WindowServer's real-time desktop luma behind the sidebar with the sidebar's
 * own veil opacity so text adapts accurately at every translucency setting.
 */
export function effectiveSidebarLuminance(
  desktopBrightness: number,
  leftAlpha: number,
  themeDark: boolean
): number {
  const desktop = clamp01(desktopBrightness)
  const alpha = clamp01(leftAlpha)
  const veilLuminance = themeDark ? DARK_VEIL_LUMINANCE : LIGHT_VEIL_LUMINANCE
  return desktop * (1 - alpha) + veilLuminance * alpha
}

export type LiquidGlassContrastTracker = {
  consume: (
    desktopBrightness: number,
    leftAlpha: number,
    themeDark: boolean
  ) => { ink: LiquidGlassSidebarInk; changed: boolean }
  currentInk: () => LiquidGlassSidebarInk | null
  reset: () => void
}

/** Hysteresis decision modeled on Open Menu Bar's SurfaceContrastDecision to prevent flicker. */
export function createLiquidGlassContrastTracker(): LiquidGlassContrastTracker {
  let ink: LiquidGlassSidebarInk | null = null

  return {
    consume(desktopBrightness, leftAlpha, themeDark) {
      if (!Number.isFinite(desktopBrightness) || desktopBrightness < 0 || desktopBrightness > 1) {
        return { ink: ink ?? (themeDark ? 'light' : 'dark'), changed: false }
      }
      const luminance = effectiveSidebarLuminance(desktopBrightness, leftAlpha, themeDark)
      const previous = ink
      if (ink === null) {
        ink = luminance >= INITIAL_INK_THRESHOLD ? 'dark' : 'light'
      } else if (luminance >= DARK_INK_THRESHOLD) {
        ink = 'dark'
      } else if (luminance <= LIGHT_INK_THRESHOLD) {
        ink = 'light'
      }
      return { ink, changed: previous !== ink }
    },
    currentInk() {
      return ink
    },
    reset() {
      ink = null
    }
  }
}
