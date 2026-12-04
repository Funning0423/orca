const WHEEL_SEQUENCE_GAP_MS = 145

type ScrollTrackingOptions = {
  pauseStationaryHover: boolean
  getPosition: () => number | null
  clearMotion: () => void
  resumeMotion: (position: number) => void
  invalidate: () => void
}

export function trackDockScroll(
  container: HTMLElement,
  {
    pauseStationaryHover,
    getPosition,
    clearMotion,
    resumeMotion,
    invalidate
  }: ScrollTrackingOptions
): { isParked: () => boolean; pointerMoved: () => void; clear: () => void; dispose: () => void } {
  const canPause = pauseStationaryHover && 'onscrollend' in container
  let lastPointerMove = -Infinity
  let lastWheel = -Infinity
  let parked: { scroller: EventTarget; position: number } | null = null
  let resumeTimer: ReturnType<typeof setTimeout> | undefined
  const clear = (): void => {
    clearTimeout(resumeTimer)
    parked = null
  }
  const resumeWhenWheelRests = (): void => {
    if (!parked) {
      return
    }
    const remaining = WHEEL_SEQUENCE_GAP_MS - (performance.now() - lastWheel)
    if (remaining > 0) {
      resumeTimer = setTimeout(resumeWhenWheelRests, remaining)
      return
    }
    const { position } = parked
    clear()
    resumeMotion(position)
  }
  const onWheel = (event: WheelEvent): void => {
    if (!event.ctrlKey && Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      lastWheel = performance.now()
    }
  }
  const onScroll = (event: Event): void => {
    if (canPause && event.target) {
      if (parked?.scroller === event.target) {
        clearTimeout(resumeTimer)
      }
      const position = getPosition()
      const now = performance.now()
      if (position !== null && now - lastWheel < 160 && now - lastPointerMove > 80) {
        // Scrolling moves rows beneath a stationary pointer without retargeting every frame.
        parked = { scroller: event.target, position }
        clearMotion()
        return
      }
    }
    invalidate()
  }
  const onScrollEnd = (event: Event): void => {
    if (parked && event.target === parked.scroller) {
      // Chromium can end individual wheel bursts before the user has stopped the sequence.
      clearTimeout(resumeTimer)
      resumeWhenWheelRests()
    }
  }
  const sizeObserver = new ResizeObserver(invalidate)
  sizeObserver.observe(container)
  const contentObserver = new MutationObserver(invalidate)
  contentObserver.observe(container, { childList: true, subtree: true })
  container.addEventListener('scroll', onScroll, { capture: true, passive: true })
  if (canPause) {
    container.addEventListener('wheel', onWheel, { capture: true, passive: true })
    container.addEventListener('scrollend', onScrollEnd, { capture: true, passive: true })
  }
  return {
    isParked: () => parked !== null,
    pointerMoved: () => {
      clear()
      if (canPause) {
        lastPointerMove = performance.now()
      }
    },
    clear,
    dispose: () => {
      clear()
      sizeObserver.disconnect()
      contentObserver.disconnect()
      container.removeEventListener('scroll', onScroll, true)
      container.removeEventListener('wheel', onWheel, true)
      container.removeEventListener('scrollend', onScrollEnd, true)
    }
  }
}
