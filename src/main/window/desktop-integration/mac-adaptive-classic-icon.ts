import { app, nativeImage, nativeTheme } from 'electron'
import promptLightMacIcon from '../../../../resources/app-icons/orca-prompt-light-mac.png?asset'
import promptDarkMacIcon from '../../../../resources/app-icons/orca-prompt-dark-mac.png?asset'
import { normalizeAppIconId } from '../../../shared/app-lifecycle/identity/app-icon'

const isMac = process.platform === 'darwin'
let activeAppIconValue: unknown = 'classic'
let listenerRegistered = false

export const MAC_DOCK_ICON_SCRIPT = [
  'use framework "AppKit"',
  'use scripting additions',
  'set appPath to system attribute "ORCA_APP_BUNDLE_PATH"',
  'set iconPath to system attribute "ORCA_APP_ICON_PATH"',
  "set image to current application's NSImage's alloc()'s initWithContentsOfFile:iconPath",
  'if image is missing value then error "Orca app icon image could not be loaded"',
  "set ok to current application's NSWorkspace's sharedWorkspace()'s setIcon:image forFile:appPath options:0",
  'if ok is false then error "Orca app icon could not be persisted"'
]

export const MAC_DOCK_ICON_CLEAR_SCRIPT = [
  'use framework "AppKit"',
  'use scripting additions',
  'set appPath to system attribute "ORCA_APP_BUNDLE_PATH"',
  "set ok to current application's NSWorkspace's sharedWorkspace()'s setIcon:(missing value) forFile:appPath options:0",
  'if ok is false then error "Orca app icon could not be cleared"'
]

export function getClassicMacIconPath(): string {
  return nativeTheme.shouldUseDarkColors ? promptDarkMacIcon : promptLightMacIcon
}

export function createClassicMacIconImage(): Electron.NativeImage {
  return nativeImage.createFromPath(getClassicMacIconPath())
}

export function trackMacAdaptiveClassicIcon(value: unknown): void {
  activeAppIconValue = value
  if (!isMac || listenerRegistered) {
    return
  }
  listenerRegistered = true
  // Switch the live Dock tile automatically between white (Light mode) and black (Dark mode).
  nativeTheme.on('updated', () => {
    if (normalizeAppIconId(activeAppIconValue) !== 'classic') {
      return
    }
    const image = createClassicMacIconImage()
    if (!image.isEmpty()) {
      app.dock?.setIcon(image)
    }
  })
}
