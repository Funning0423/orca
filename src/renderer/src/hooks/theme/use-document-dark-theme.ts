import { useAppStore } from '@/store'
import { useSystemPrefersDark } from '@/hooks/theme/use-system-prefers-dark'
import { resolvePaintedDark } from '@/app-shell/appearance/terminal-app-theme'
import { usePluginViewCaptureStore } from '@/store/plugins/capture/plugin-view-capture'

function useRequestedTheme(): {
  requestedDark: boolean
  systemPrefersDark: boolean
  captureDark: boolean | null
} {
  const theme = useAppStore((s) => s.settings?.theme ?? 'system')
  const systemPrefersDark = useSystemPrefersDark(theme === 'system')
  // `orca plugin shot --theme` paints the other mode for one capture, leaving the setting alone.
  const captureDark = usePluginViewCaptureStore((s) => s.dark)
  const requestedDark = captureDark ?? (theme === 'system' ? systemPrefersDark : theme === 'dark')
  return { requestedDark, systemPrefersDark, captureDark }
}

/** The mode the Appearance setting asks for; it picks the app and terminal theme slots. */
export function useSettingsDarkTheme(): boolean {
  return useRequestedTheme().requestedDark
}

/** The mode Orca is painted in: the requested one, unless Match Terminal follows a terminal
 *  theme of the other mode. */
export function useDocumentDarkTheme(): boolean {
  const { requestedDark, systemPrefersDark, captureDark } = useRequestedTheme()
  const paintedDark = useAppStore((s) =>
    resolvePaintedDark(s.settings, requestedDark, systemPrefersDark)
  )
  return captureDark ?? paintedDark
}
