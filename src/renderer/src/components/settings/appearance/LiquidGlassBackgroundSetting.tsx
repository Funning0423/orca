import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import {
  DEFAULT_LIQUID_GLASS_TRANSLUCENCY,
  liquidGlassBackgroundPreference,
  liquidGlassTranslucencyPreference
} from '../../../../../shared/app-lifecycle/windows/window-material'
import type { SettingsSearchEntry } from '../search/settings-search'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { Slider } from '../../ui/slider'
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
  const translucency = liquidGlassTranslucencyPreference(settings)
  const translucencyPercent = Math.round(translucency * 100)
  const title = t('settings.appearance.liquidGlassBackground.title', 'Liquid Glass background')
  const baseDescription = t(
    'settings.appearance.liquidGlassBackground.description',
    'Use a translucent glass sidebar and calmer reading canvas over the desktop. Turn off for solid two-zone surfaces.'
  )
  const reducedEffectsActive = settings.reduceVisualEffects === true || prefersReducedTransparency
  const translucentConflict = activeWindowMaterial() === 'translucent'
  const sliderDisabled = reducedEffectsActive || translucentConflict
  const description =
    checked && reducedEffectsActive
      ? t(
          'settings.appearance.liquidGlassBackground.reducedEffects',
          'Showing solid surfaces while Reduce Visual Effects or system Reduce Transparency is on. Your saved choice is kept.'
        )
      : checked && translucentConflict
        ? t(
            'settings.appearance.liquidGlassBackground.translucentWindowConflict',
            'Legacy Translucent window material disables macOS vibrancy; your saved choice is kept.'
          )
        : baseDescription
  const translucencyTitle = t(
    'settings.appearance.liquidGlassBackground.translucencyTitle',
    'Background translucency'
  )

  return (
    <SearchableSetting
      title={title}
      description={entry?.description ?? baseDescription}
      keywords={entry?.keywords ?? ['liquid', 'glass', 'translucent', 'translucency', 'sidebar']}
      forceVisible={forceVisible}
    >
      <div className="space-y-3">
        <SettingsSwitchRow
          label={title}
          description={description}
          checked={checked}
          onChange={() => updateSettings({ liquidGlassBackground: !checked })}
        />
        {checked ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5 pb-1 pl-0.5">
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-medium text-foreground">{translucencyTitle}</div>
              <p className="text-xs text-muted-foreground">
                {t(
                  'settings.appearance.liquidGlassBackground.translucencyDescription',
                  'Adjust how clearly the desktop shows through the glass. Sidebar text and monochrome icons adapt automatically.'
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {t('settings.appearance.liquidGlassBackground.frosted', 'Frosted')}
              </span>
              <div className="w-36">
                <Slider
                  disabled={sliderDisabled}
                  min={0}
                  max={100}
                  step={5}
                  value={[translucencyPercent]}
                  thumbLabels={[translucencyTitle]}
                  onValueChange={([value]) => {
                    const next = Math.round(value ?? DEFAULT_LIQUID_GLASS_TRANSLUCENCY * 100) / 100
                    updateSettings({ liquidGlassTranslucency: next })
                  }}
                />
              </div>
              <span className="text-xs text-muted-foreground">
                {t('settings.appearance.liquidGlassBackground.clear', 'Clear')}
              </span>
              <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">
                {translucencyPercent}%
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </SearchableSetting>
  )
}
