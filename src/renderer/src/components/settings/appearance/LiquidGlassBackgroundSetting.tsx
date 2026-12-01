import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { liquidGlassBackgroundPreference } from '../../../../../shared/app-lifecycle/windows/window-material'
import type { SettingsSearchEntry } from '../search/settings-search'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { useMediaQuery } from '@/hooks/use-media-query'
import { activeWindowMaterial } from '@/app-shell/appearance/window-material-runtime'
import { useTranslate } from '@/i18n/use-translate'

const REDUCED_TRANSPARENCY_QUERY = '(prefers-reduced-transparency: reduce)'

export function LiquidGlassBackgroundSetting({
  entry,
  settings,
  updateSettings,
  forceVisible = false
}: {
  entry: SettingsSearchEntry | undefined
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
  forceVisible?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const prefersReducedTransparency = useMediaQuery(REDUCED_TRANSPARENCY_QUERY)
  const checked = liquidGlassBackgroundPreference(settings)
  const title = t('settings.appearance.liquidGlassBackground.title', 'Liquid Glass background')
  const baseDescription = t(
    'settings.appearance.liquidGlassBackground.description',
    'Use a translucent glass sidebar and calmer reading canvas over the desktop. Turn off for solid two-zone surfaces.'
  )
  const reducedEffectsActive = settings.reduceVisualEffects === true || prefersReducedTransparency
  const description =
    checked && reducedEffectsActive
      ? t(
          'settings.appearance.liquidGlassBackground.reducedEffects',
          'Showing solid surfaces while Reduce Visual Effects or system Reduce Transparency is on. Your saved choice is kept.'
        )
      : checked && activeWindowMaterial() === 'translucent'
        ? t(
            'settings.appearance.liquidGlassBackground.translucentWindowConflict',
            'Legacy Translucent window material disables macOS vibrancy; your saved choice is kept.'
          )
        : baseDescription

  return (
    <SearchableSetting
      title={title}
      description={entry?.description ?? baseDescription}
      keywords={entry?.keywords ?? ['liquid', 'glass', 'translucent', 'sidebar']}
      forceVisible={forceVisible}
    >
      <SettingsSwitchRow
        label={title}
        description={description}
        checked={checked}
        onChange={() => updateSettings({ liquidGlassBackground: !checked })}
      />
    </SearchableSetting>
  )
}
