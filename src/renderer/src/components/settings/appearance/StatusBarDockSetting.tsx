import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { setStatusBarDocked, useStatusBarDocked } from '../../status-bar/status-bar-dock-mode'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { SearchableSetting } from '../section-layout/SearchableSetting'

/** Lets users switch between the full bottom status strip and the compact sidebar-footer popover. */
export function StatusBarDockSetting(): React.JSX.Element {
  const t = useTranslate()
  const statusBarDocked = useStatusBarDocked()
  const title = t('statusBar.dockBottomBar', 'Dock bottom bar')
  const description = t(
    'statusBar.dockBottomBarDescription',
    'Show the status bar across the bottom of the window. Turn off to keep status and usage neatly folded into the sidebar footer.'
  )

  return (
    <SearchableSetting
      title={title}
      description={description}
      keywords={['status bar', 'dock', 'fold', 'sidebar', 'footer']}
    >
      <SettingsSwitchRow
        label={title}
        description={description}
        checked={statusBarDocked}
        onChange={() => setStatusBarDocked(!statusBarDocked)}
      />
    </SearchableSetting>
  )
}
