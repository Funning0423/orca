import { ipcRenderer } from 'electron'
import {
  LIQUID_GLASS_BACKGROUND_ARGUMENT,
  LIQUID_GLASS_BACKGROUND_CHANNEL,
  LIQUID_GLASS_FOOTER_INK_CHANNEL,
  LIQUID_GLASS_HEADER_INK_CHANNEL,
  LIQUID_GLASS_SEARCH_INK_CHANNEL,
  LIQUID_GLASS_TABS_INK_CHANNEL,
  LIQUID_GLASS_SIDEBAR_INK_CHANNEL,
  LIQUID_GLASS_SIDEBAR_WIDTH_CHANNEL
} from '../../shared/app-lifecycle/windows/window-material'

export function installLiquidGlassBackground(argv: readonly string[]): void {
  if (process.platform !== 'darwin') {
    return
  }
  let enabled = argv.includes(LIQUID_GLASS_BACKGROUND_ARGUMENT)
  let sidebarInk: 'dark' | 'light' | null = null
  let footerInk: 'dark' | 'light' | null = null
  let headerInk: 'dark' | 'light' | null = null
  let searchInk: 'dark' | 'light' | null = null
  let tabsInk: 'dark' | 'light' | null = null
  let lastReportedWidth = 0
  let observedSidebar: Element | null = null
  let resizeObserver: ResizeObserver | null = null
  let reportTimer: ReturnType<typeof setTimeout> | undefined

  const apply = (): void => {
    const root = typeof document === 'undefined' ? null : document.documentElement
    if (!root) {
      return
    }
    const set = (key: string, value: string | undefined): void => {
      if (root.dataset[key] === value) {
        return
      }
      if (value === undefined) {
        delete root.dataset[key]
      } else {
        root.dataset[key] = value
      }
    }
    set('liquidGlassBackground', enabled ? 'glass' : 'solid')
    set('liquidGlassSidebarInk', enabled ? (sidebarInk ?? undefined) : undefined)
    set('liquidGlassFooterInk', enabled ? (footerInk ?? undefined) : undefined)
    set('liquidGlassHeaderInk', enabled ? (headerInk ?? undefined) : undefined)
    set('liquidGlassTabsInk', enabled ? (tabsInk ?? undefined) : undefined)
    set('liquidGlassSearchInk', enabled ? (searchInk ?? undefined) : undefined)
  }

  const reportSidebarWidth = (width: number): void => {
    const rounded = Math.round(width)
    if (rounded < 80 || Math.abs(rounded - lastReportedWidth) <= 2) {
      return
    }
    lastReportedWidth = rounded
    if (typeof ipcRenderer?.send === 'function') {
      ipcRenderer.send(LIQUID_GLASS_SIDEBAR_WIDTH_CHANNEL, rounded)
    }
  }

  const syncSidebarObserver = (): void => {
    if (typeof document === 'undefined' || typeof ResizeObserver !== 'function') {
      return
    }
    const target = document.querySelector('[data-app-left-column][data-sidebar-open]')
    if (target === observedSidebar) {
      return
    }
    resizeObserver?.disconnect()
    clearTimeout(reportTimer)
    observedSidebar = target
    if (!target) {
      return
    }
    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) {
        clearTimeout(reportTimer)
        reportTimer = setTimeout(reportSidebarWidth, 120, entry.contentRect.width)
      }
    })
    resizeObserver.observe(target)
    reportSidebarWidth(target.getBoundingClientRect().width)
  }

  const startTrackingSidebar = (): void => {
    apply()
    syncSidebarObserver()
    if (
      typeof MutationObserver === 'function' &&
      typeof document !== 'undefined' &&
      document.body
    ) {
      const mutationObserver = new MutationObserver(() => {
        syncSidebarObserver()
      })
      mutationObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-sidebar-open']
      })
    }
  }

  if (typeof ipcRenderer?.on === 'function') {
    ipcRenderer.on(LIQUID_GLASS_BACKGROUND_CHANNEL, (_event, value: unknown) => {
      enabled = value === true
      if (!enabled) {
        sidebarInk = null
        footerInk = null
        headerInk = null
        searchInk = null
        tabsInk = null
      }
      apply()
    })
    ipcRenderer.on(LIQUID_GLASS_SIDEBAR_INK_CHANNEL, (_event, value: unknown) => {
      sidebarInk = value === 'dark' || value === 'light' ? value : null
      apply()
    })
    ipcRenderer.on(LIQUID_GLASS_FOOTER_INK_CHANNEL, (_event, value: unknown) => {
      footerInk = value === 'dark' || value === 'light' ? value : null
      apply()
    })
    ipcRenderer.on(LIQUID_GLASS_HEADER_INK_CHANNEL, (_event, value: unknown) => {
      headerInk = value === 'dark' || value === 'light' ? value : null
      apply()
    })
    ipcRenderer.on(LIQUID_GLASS_TABS_INK_CHANNEL, (_event, value: unknown) => {
      tabsInk = value === 'dark' || value === 'light' ? value : null
      apply()
    })
    ipcRenderer.on(LIQUID_GLASS_SEARCH_INK_CHANNEL, (_event, value: unknown) => {
      searchInk = value === 'dark' || value === 'light' ? value : null
      apply()
    })
  }

  if (typeof document !== 'undefined' && document.documentElement) {
    apply()
    if (
      document.readyState === 'loading' &&
      typeof window !== 'undefined' &&
      typeof window.addEventListener === 'function'
    ) {
      window.addEventListener('DOMContentLoaded', startTrackingSidebar, { once: true })
    } else {
      startTrackingSidebar()
    }
  } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('DOMContentLoaded', startTrackingSidebar, { once: true })
  }
}
