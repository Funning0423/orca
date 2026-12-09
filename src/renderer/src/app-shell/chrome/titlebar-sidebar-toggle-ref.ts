let toggle: HTMLButtonElement | null = null

/** Ref callback for the titlebar's sidebar toggle, so focus fallbacks use this exact button, not a CSS query. */
export function registerTitlebarSidebarToggle(
  node: HTMLButtonElement | null
): (() => void) | undefined {
  if (!node) {
    return undefined
  }
  toggle = node
  return () => unregisterTitlebarSidebarToggle(node)
}

/** Clear only if this node is still the registered one (another titlebar may have mounted since). */
export function unregisterTitlebarSidebarToggle(node: HTMLButtonElement): void {
  if (toggle === node) {
    toggle = null
  }
}

export function getTitlebarSidebarToggle(): HTMLButtonElement | null {
  if (!toggle?.isConnected) {
    return null
  }
  const collapsed = toggle.closest('[data-macos-sidebar-row]:not([data-sidebar-open])')
  return collapsed?.querySelector<HTMLButtonElement>('[data-app-rail-item="workspaces"]') ?? toggle
}

export function handOffSidebarToggleFocus(
  from: HTMLElement,
  getTarget: () => HTMLElement | null
): void {
  if (document.activeElement !== from) {
    return
  }
  requestAnimationFrame(() => {
    if (document.activeElement === from || document.activeElement === document.body) {
      getTarget()?.focus({ preventScroll: true })
    }
  })
}
