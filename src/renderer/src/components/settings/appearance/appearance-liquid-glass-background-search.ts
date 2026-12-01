import type { SettingsSearchEntry } from '../search/settings-search'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { getRendererAppPlatform } from '@/app-shell/platform/renderer-app-platform'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'

const getLiquidGlassBackgroundEntryCatalog = createLocalizedCatalog((): SettingsSearchEntry[] => [
  {
    title: translate('settings.appearance.liquidGlassBackground.title', 'Liquid Glass background'),
    description: translate(
      'settings.appearance.liquidGlassBackground.description',
      'Use a translucent glass sidebar and calmer reading canvas over the desktop. Turn off for solid two-zone surfaces.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'settings.appearance.liquidGlassBackground.keywords.liquid',
        'liquid'
      ),
      ...translateSearchKeyword(
        'settings.appearance.liquidGlassBackground.keywords.glass',
        'glass'
      ),
      ...translateSearchKeyword(
        'settings.appearance.liquidGlassBackground.keywords.translucent',
        'translucent'
      ),
      ...translateSearchKeyword(
        'settings.appearance.liquidGlassBackground.keywords.vibrancy',
        'vibrancy'
      ),
      ...translateSearchKeyword(
        'settings.appearance.liquidGlassBackground.translucencyTitle',
        'Background translucency'
      ),
      ...translateSearchKeyword('settings.appearance.reduceVisualEffects.keywords.blur', 'blur'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.5bff6a2ef0', 'sidebar')
    ]
  }
])

type LiquidGlassBackgroundSearchOptions = {
  showLiquidGlassBackground?: boolean
}

export function getLiquidGlassBackgroundEntries(
  options: LiquidGlassBackgroundSearchOptions = {}
): SettingsSearchEntry[] {
  const show =
    options.showLiquidGlassBackground ??
    (getRendererAppPlatform() === 'darwin' && !isWebClientLocation())
  return show ? getLiquidGlassBackgroundEntryCatalog() : []
}
