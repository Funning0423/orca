const OPEN_POPUP_TRIGGER_SELECTOR =
  '[aria-expanded="true"], [data-slot="popover-trigger"][data-state="open"], [data-slot="dropdown-menu-trigger"][data-state="open"], [data-slot="select-trigger"][data-state="open"], [data-slot="hover-card-trigger"][data-state="open"]'

const POPUP_TRIGGER_SELECTOR =
  '[aria-haspopup], [data-slot="popover-trigger"], [data-slot="dropdown-menu-trigger"], [data-slot="select-trigger"]'

export function hasOpenPopupTrigger(container: HTMLElement): boolean {
  return container.querySelector(OPEN_POPUP_TRIGGER_SELECTOR) !== null
}

export function isPopupTriggerTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(POPUP_TRIGGER_SELECTOR) !== null
}

export function observeOpenPopupTriggers(container: HTMLElement, onOpen: () => void): () => void {
  const observer = new MutationObserver(() => {
    if (hasOpenPopupTrigger(container)) {
      onOpen()
    }
  })
  observer.observe(container, {
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-expanded', 'data-state']
  })
  return () => observer.disconnect()
}
