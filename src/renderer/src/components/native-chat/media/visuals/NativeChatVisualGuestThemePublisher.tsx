import { useEffect } from 'react'
import { useAppStore } from '@/store/index'
import { THEME_TRANSITION_DISABLED_CLASS } from '@/app-shell/appearance/document-theme'
import { webviewRegistry } from '@/components/browser-pane/host-guest/webview-registry'
import {
  nativeChatAppearanceStyle,
  NATIVE_CHAT_APPEARANCE_ROOT_CLASS
} from '../../appearance/native-chat-appearance-style'
import { useNativeChatStoreAppearanceStyle } from '../../appearance/use-native-chat-store-appearance-style'
import { readNativeChatVisualTheme } from './use-native-chat-visual-theme'

let published: string | null = null

/** Resolve the same chat scope even when Open or session restore has no mounted transcript. */
export function publishNativeChatVisualGuestTheme(): void {
  const publish = window.api?.nativeChat?.publishVisualGuestTheme
  if (!publish) {
    return
  }
  const style = nativeChatAppearanceStyle(useAppStore.getState().settings)
  const probe = document.createElement('div')
  probe.hidden = true
  probe.className = NATIVE_CHAT_APPEARANCE_ROOT_CLASS
  for (const [name, value] of Object.entries(style)) {
    if (name.startsWith('--')) {
      probe.style.setProperty(name, String(value))
    }
  }
  if (style.color) {
    probe.style.color = style.color
  }
  if (style.colorScheme) {
    probe.style.colorScheme = style.colorScheme
    probe.dataset.nativeChatScheme = style.colorScheme
  }
  document.body.appendChild(probe)
  const theme = readNativeChatVisualTheme(probe)
  probe.remove()
  const snapshot = JSON.stringify(theme)
  if (snapshot !== published) {
    publish(theme)
    published = snapshot
  }
}

/** One subscriber outlives file panes; theme updates never reload their documents. */
export function NativeChatVisualGuestThemePublisher(): null {
  const style = useNativeChatStoreAppearanceStyle()
  useEffect(() => {
    const refreshMountedGuests = (): void => {
      if (webviewRegistry.size || document.querySelector('webview')) {
        publishNativeChatVisualGuestTheme()
      }
    }
    refreshMountedGuests()
    const root = document.documentElement
    const readThemeInputs = (): string =>
      `${[...root.classList].filter((name) => name !== THEME_TRANSITION_DISABLED_CLASS).join(' ')}\n${root.getAttribute('style')}`
    let previous = readThemeInputs()
    const observer = new MutationObserver(() => {
      const next = readThemeInputs()
      if (next !== previous) {
        previous = next
        refreshMountedGuests()
      }
    })
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['class', 'style']
    })
    return () => observer.disconnect()
  }, [style])
  return null
}
