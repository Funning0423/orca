// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest'
import { SETTINGS_STORAGE_KEY, UI_STORAGE_KEY } from '../web-storage'
import { getStoredSettings } from './web-preferences-store'

describe('web composer details default', () => {
  afterEach(() => {
    window.localStorage.clear()
  })

  it('starts hidden for new and legacy browsers and keeps an explicit opt-in after migration', () => {
    expect(getStoredSettings().nativeChatComposerDetails).toBe(false)
    window.localStorage.clear()

    window.localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({ sidebarWidth: 280 }))
    expect(getStoredSettings().nativeChatComposerDetails).toBe(false)

    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        theme: 'dark',
        nativeChatComposerDetails: true,
        nativeChatComposerDetailsHiddenDefaultV2: true
      })
    )
    expect(getStoredSettings().nativeChatComposerDetails).toBe(true)
  })
})
