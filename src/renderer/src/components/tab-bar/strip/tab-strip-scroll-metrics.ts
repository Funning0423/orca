export type TabStripOverflowState = {
  hasOverflow: boolean
  canScrollStart: boolean
  canScrollEnd: boolean
}

export const EMPTY_TAB_STRIP_OVERFLOW_STATE: TabStripOverflowState = {
  hasOverflow: false,
  canScrollStart: false,
  canScrollEnd: false
}

/** A mouse wheel only scrolls vertically; turn it sideways on a horizontal strip. */
export function scrollStripSidewaysOnWheel(el: HTMLElement, event: WheelEvent): boolean {
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
    return false
  }
  event.preventDefault()
  el.scrollLeft += event.deltaY
  return true
}

export type TabStripThumbLayout = {
  widthPx: number
  leftPx: number
}

type TabStripScrollBox = Pick<HTMLElement, 'scrollWidth' | 'clientWidth' | 'scrollLeft'>

export const TAB_STRIP_THUMB_MIN_WIDTH_PX = 18

const OVERFLOW_EPSILON_PX = 1

export function computeTabStripOverflowState(el: TabStripScrollBox): TabStripOverflowState {
  const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth)
  const hasOverflow = maxScrollLeft > OVERFLOW_EPSILON_PX

  return {
    hasOverflow,
    canScrollStart: hasOverflow && el.scrollLeft > OVERFLOW_EPSILON_PX,
    canScrollEnd: hasOverflow && el.scrollLeft < maxScrollLeft - OVERFLOW_EPSILON_PX
  }
}

export function readTabStripNavigation(strip: HTMLElement): TabStripOverflowState {
  if (!strip.closest('[data-tab-pill-track]')) {
    return computeTabStripOverflowState(strip)
  }
  const { scrollWidth, clientWidth, scrollLeft } = strip
  const tail = strip.lastElementChild
  const tailStyle = tail?.hasAttribute('data-tab-strip-slot') ? getComputedStyle(tail) : undefined
  const tailRoom =
    tail?.querySelector('[data-tab-close-button]') && tailStyle
      ? Number.parseFloat(tailStyle.getPropertyValue('--tab-close-room')) || 0
      : 0
  const expansion = Array.from(strip.children).reduce(
    (total, slot) =>
      total +
      (Number.parseFloat(
        (slot === tail && tailStyle ? tailStyle : getComputedStyle(slot)).getPropertyValue(
          '--tab-close-expansion'
        )
      ) || 0),
    0
  )
  const wasOverflowing = strip.hasAttribute('data-tab-strip-overflow')
  const gutter =
    tailRoom && wasOverflowing ? Number.parseFloat(tailStyle?.marginInlineEnd ?? '') || 0 : 0
  const restingWidth = scrollWidth - expansion - gutter
  strip.toggleAttribute(
    'data-tab-strip-scrollable',
    scrollWidth - clientWidth > OVERFLOW_EPSILON_PX
  )
  // Use the same compact capacity before and after the gutter enters the scroller.
  const needsGutter =
    (wasOverflowing ? restingWidth + tailRoom : scrollWidth) - clientWidth > OVERFLOW_EPSILON_PX
  const navigation = computeTabStripOverflowState({
    scrollWidth: needsGutter ? restingWidth + tailRoom : clientWidth,
    clientWidth,
    scrollLeft
  })
  strip.toggleAttribute(
    'data-tab-strip-tail-docked',
    Boolean(tailRoom && navigation.hasOverflow && !navigation.canScrollEnd)
  )
  return navigation
}

export function computeTabStripThumbLayout(
  trackWidthPx: number,
  el: TabStripScrollBox
): TabStripThumbLayout {
  if (trackWidthPx <= 0) {
    return { widthPx: 0, leftPx: 0 }
  }

  const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth)
  const sizeFraction = el.scrollWidth > 0 ? Math.min(1, el.clientWidth / el.scrollWidth) : 1
  const offsetFraction = maxScrollLeft > OVERFLOW_EPSILON_PX ? el.scrollLeft / maxScrollLeft : 0
  const widthPx = Math.min(
    trackWidthPx,
    Math.max(TAB_STRIP_THUMB_MIN_WIDTH_PX, sizeFraction * trackWidthPx)
  )
  const maxLeftPx = Math.max(0, trackWidthPx - widthPx)

  return {
    widthPx,
    leftPx: offsetFraction * maxLeftPx
  }
}

export function getTabStripScrollMaskClassName(metrics: TabStripOverflowState): string {
  if (!metrics.hasOverflow) {
    return ''
  }

  const classes: string[] = []
  if (metrics.canScrollStart) {
    classes.push('terminal-tab-strip--fade-start')
  }
  if (metrics.canScrollEnd) {
    classes.push('terminal-tab-strip--fade-end')
  }
  return classes.join(' ')
}

export function sameTabStripOverflowState(
  left: TabStripOverflowState,
  right: TabStripOverflowState
): boolean {
  return (
    left.hasOverflow === right.hasOverflow &&
    left.canScrollStart === right.canScrollStart &&
    left.canScrollEnd === right.canScrollEnd
  )
}
