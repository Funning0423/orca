/** What sits behind the main window's translucent surfaces: nothing, the desktop, or the blurred desktop. */
export type WindowMaterial = 'off' | 'translucent' | 'blur'

const WINDOW_MATERIAL_ARGUMENT_PREFIX = '--orca-window-material='
export const LIQUID_GLASS_BACKGROUND_ARGUMENT = '--orca-liquid-glass-background'
export const LIQUID_GLASS_BACKGROUND_CHANNEL = 'window:liquid-glass-background'
export const LIQUID_GLASS_SIDEBAR_INK_CHANNEL = 'window:liquid-glass-sidebar-ink'
export const LIQUID_GLASS_FOOTER_INK_CHANNEL = 'window:liquid-glass-footer-ink'
export const LIQUID_GLASS_HEADER_INK_CHANNEL = 'window:liquid-glass-header-ink'
export const LIQUID_GLASS_TABS_INK_CHANNEL = 'window:liquid-glass-tabs-ink'
export const LIQUID_GLASS_SEARCH_INK_CHANNEL = 'window:liquid-glass-search-ink'
export const LIQUID_GLASS_SIDEBAR_WIDTH_CHANNEL = 'window:liquid-glass-sidebar-width'
export const DEFAULT_LIQUID_GLASS_TRANSLUCENCY = 0.7

export type WindowMaterialSettings = {
  /** Main-window backdrop shown through translucent terminals; creation-time, so changes need a restart. */
  windowMaterial?: WindowMaterial
  /** Legacy switch, read only when `windowMaterial` is unset (see windowMaterialPreference). */
  windowBackgroundBlur?: boolean
  /** Main window's desktop chrome; separate from the terminal's backdrop and opacity. */
  liquidGlassBackground?: boolean
  /** How clear (1) vs frosted (0) the Liquid Glass backdrop appears behind the chrome. */
  liquidGlassTranslucency?: number
  /** Drops modal/backdrop blur and the window material for remote or GPU-less sessions (#20936). */
  reduceVisualEffects?: boolean
}

type WindowMaterialInputs = WindowMaterialSettings & { terminalBackgroundOpacity?: number }

export function normalizeLiquidGlassBackground(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

export function normalizeLiquidGlassTranslucency(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return undefined
  }
  return Math.round(Math.min(1, Math.max(0, value)) * 100) / 100
}

export function sanitizeLiquidGlassSettingUpdates(
  updates: Partial<WindowMaterialSettings>,
  sanitizedUpdates: Partial<WindowMaterialSettings>
): void {
  if (typeof updates.liquidGlassBackground !== 'boolean') {
    delete sanitizedUpdates.liquidGlassBackground
  }
  if ('liquidGlassTranslucency' in updates) {
    const normalized = normalizeLiquidGlassTranslucency(updates.liquidGlassTranslucency)
    if (normalized === undefined) {
      delete sanitizedUpdates.liquidGlassTranslucency
    } else {
      sanitizedUpdates.liquidGlassTranslucency = normalized
    }
  }
}

export function liquidGlassTranslucencyPreference(settings: WindowMaterialSettings): number {
  return (
    normalizeLiquidGlassTranslucency(settings.liquidGlassTranslucency) ??
    DEFAULT_LIQUID_GLASS_TRANSLUCENCY
  )
}

/** The old inherited blur=false default cannot distinguish a user's choice. An explicit Opaque can. */
export function liquidGlassBackgroundPreference(settings: WindowMaterialSettings): boolean {
  return (
    normalizeLiquidGlassBackground(settings.liquidGlassBackground) ??
    settings.windowMaterial !== 'off'
  )
}

/** An explicitly unblurred legacy window is created transparent, which precludes macOS vibrancy. */
export function resolveLiquidGlassBackground(
  settings: WindowMaterialSettings | undefined,
  platform: NodeJS.Platform,
  prefersReducedTransparency: boolean,
  windowMaterial: WindowMaterial
): boolean {
  return (
    platform === 'darwin' &&
    settings !== undefined &&
    settings.reduceVisualEffects !== true &&
    !prefersReducedTransparency &&
    windowMaterial !== 'translucent' &&
    liquidGlassBackgroundPreference(settings)
  )
}

function isWindowMaterial(value: unknown): value is WindowMaterial {
  return value === 'off' || value === 'translucent' || value === 'blur'
}

/** The user's choice. Profiles from before `windowMaterial` carry it in the legacy blur switch,
 *  which never did anything on Linux, so it is not promoted to a transparent window there. */
export function windowMaterialPreference(
  settings: WindowMaterialInputs,
  platform: NodeJS.Platform
): WindowMaterial {
  if (isWindowMaterial(settings.windowMaterial)) {
    return settings.windowMaterial
  }
  return settings.windowBackgroundBlur === true && platform !== 'linux' ? 'blur' : 'off'
}

/** Where the window runs; Windows release strings look like `10.0.22631`. */
export type WindowMaterialHost = { platform: NodeJS.Platform; osRelease: string }

// Why: DWM system backdrops (acrylic) exist from Windows 11 22H2 (build 22621); earlier builds would show black.
const WINDOWS_BACKDROP_MIN_BUILD = 22621

/** Materials each host can render: Windows has no unblurred transparency, Linux compositors own blur. */
export function selectableWindowMaterials(host: WindowMaterialHost): readonly WindowMaterial[] {
  if (host.platform === 'darwin') {
    return ['off', 'translucent', 'blur']
  }
  if (host.platform === 'win32') {
    const build = Number(host.osRelease.split('.')[2])
    return build >= WINDOWS_BACKDROP_MIN_BUILD ? ['off', 'blur'] : ['off']
  }
  return ['off', 'translucent']
}

/** Maps a stored choice onto what this host renders, e.g. a macOS profile opened on Linux. */
export function hostWindowMaterial(
  material: WindowMaterial,
  host: WindowMaterialHost
): WindowMaterial {
  const selectable = selectableWindowMaterials(host)
  if (selectable.includes(material)) {
    return material
  }
  // Why only blur degrades: unblurred see-through never silently becomes a blur effect.
  return material === 'blur' && selectable.includes('translucent') ? 'translucent' : 'off'
}

/**
 * The material the main window is created with. Off unless a surface actually shows through:
 * an occluded vibrancy or alpha window still costs WindowServer composition every frame (#8482).
 */
export function resolveWindowMaterial(
  settings: WindowMaterialInputs | null | undefined,
  host: WindowMaterialHost,
  prefersReducedTransparency: boolean
): WindowMaterial {
  if (!settings || settings.reduceVisualEffects === true || prefersReducedTransparency) {
    return 'off'
  }
  const opacity = settings.terminalBackgroundOpacity
  if (opacity === undefined || !(opacity < 1)) {
    return 'off'
  }
  return hostWindowMaterial(windowMaterialPreference(settings, host.platform), host)
}

export function formatWindowMaterialArgument(material: WindowMaterial): string {
  return `${WINDOW_MATERIAL_ARGUMENT_PREFIX}${material}`
}

/** Read once by the renderer: the material is fixed when the window is created. */
export function parseWindowMaterialArgument(argv: readonly string[]): WindowMaterial {
  const value = argv
    .find((arg) => arg.startsWith(WINDOW_MATERIAL_ARGUMENT_PREFIX))
    ?.slice(WINDOW_MATERIAL_ARGUMENT_PREFIX.length)
  return isWindowMaterial(value) ? value : 'off'
}
