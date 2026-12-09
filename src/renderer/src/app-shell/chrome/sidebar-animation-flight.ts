type SidebarFlightSide = 'left' | 'right'

type VisibleAnchor =
  | { kind: 'row'; row: HTMLElement; offset: number }
  | { kind: 'range'; range: Range; offset: number }

const activeTokens: Record<SidebarFlightSide, Set<symbol>> = {
  left: new Set<symbol>(),
  right: new Set<symbol>()
}
const chatLockHolders = new Set<symbol>()
const lockedColumns = new Set<HTMLElement>()
const settleListeners = new Set<() => void>()
const CHAT_ROW_SELECTOR = '[data-native-chat-row-key]'
const BOTTOM_FOLLOW_TOLERANCE_PX = 8

function findChatScroller(column: HTMLElement): HTMLElement | null {
  for (
    let el = column.parentElement;
    el && el !== document.documentElement;
    el = el.parentElement
  ) {
    const ov = getComputedStyle(el).overflowY
    if ((ov === 'auto' || ov === 'scroll' || ov === 'overlay') && el.clientHeight > 0) {
      return el
    }
  }
  return null
}

function makeGlyphRange(doc: Document, node: Text, offset: number) {
  const text = node.data
  if (!text.length) {
    return null
  }
  const start = Math.max(0, Math.min(text.length - 1, offset))
  let idx = !/\s/.test(text[start]) ? start : -1
  for (let d = 1; idx < 0 && (start + d < text.length || start - d >= 0); d += 1) {
    if (start + d < text.length && !/\s/.test(text[start + d])) {
      idx = start + d
    } else if (start - d >= 0 && !/\s/.test(text[start - d])) {
      idx = start - d
    }
  }
  if (idx < 0) {
    return null
  }
  const range = doc.createRange()
  range.setStart(node, idx)
  range.setEnd(node, idx + 1)
  const rect = range.getBoundingClientRect()
  return rect.height > 0 ? { range, rect, idx } : null
}

/** Locate a character-level Range near `targetY` inside a long message row spanning past the viewport top. */
function findInlineTextRangeAnchor(
  row: HTMLElement,
  scrollerTop: number,
  scrollerBottom: number,
  targetY: number
): { kind: 'range'; range: Range; offset: number } | null {
  const doc = row.ownerDocument
  if (!doc || typeof doc.createRange !== 'function') {
    return null
  }
  if (typeof doc.caretRangeFromPoint === 'function') {
    const r = row.getBoundingClientRect()
    for (const x of [r.left + Math.min(48, r.width * 0.25), r.left + r.width * 0.5]) {
      const hit = doc.caretRangeFromPoint(x, targetY)
      if (hit && hit.startContainer instanceof Text && row.contains(hit.startContainer)) {
        const g = makeGlyphRange(doc, hit.startContainer, hit.startOffset)
        if (g && g.rect.bottom > scrollerTop + 2 && g.rect.top < scrollerBottom) {
          return { kind: 'range', range: g.range, offset: g.rect.top - scrollerTop }
        }
      }
    }
  }
  if (typeof doc.createTreeWalker !== 'function') {
    return null
  }
  const walker = doc.createTreeWalker(row, NodeFilter.SHOW_TEXT)
  let fallback: { kind: 'range'; range: Range; offset: number } | null = null
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!(node instanceof Text)) {
      continue
    }
    const text = node.data
    if (!text.trim().length) {
      continue
    }
    const nr = doc.createRange()
    nr.selectNodeContents(node)
    const nRect = nr.getBoundingClientRect()
    if (nRect.height <= 0 || nRect.bottom <= scrollerTop + 2 || nRect.top >= scrollerBottom) {
      continue
    }
    let lo = 0
    let hi = text.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      const probe = makeGlyphRange(doc, node, mid)
      if (!probe || probe.idx > hi || probe.idx < lo) {
        break
      }
      if (probe.rect.top >= targetY) {
        hi = probe.idx
      } else if (probe.idx >= hi) {
        break
      } else {
        lo = probe.idx + 1
      }
    }
    const g = makeGlyphRange(doc, node, lo)
    if (g && g.rect.bottom > scrollerTop + 2 && g.rect.top < scrollerBottom) {
      const cand = { kind: 'range' as const, range: g.range, offset: g.rect.top - scrollerTop }
      if (g.rect.top >= targetY - 2) {
        return cand
      }
      if (!fallback || g.rect.top > scrollerTop + fallback.offset) {
        fallback = cand
      }
    }
  }
  return fallback
}

function findVisibleAnchor(scroller: HTMLElement, column: HTMLElement): VisibleAnchor | null {
  const { top: scrollerTop, bottom: scrollerBottom } = scroller.getBoundingClientRect()
  const readingTargetY =
    scrollerTop + Math.min(44, Math.max(8, Math.floor(scroller.clientHeight * 0.16)))
  let spanningRow: HTMLElement | null = null
  for (const row of column.querySelectorAll<HTMLElement>(CHAT_ROW_SELECTOR)) {
    const rect = row.getBoundingClientRect()
    if (rect.height <= 0 || rect.bottom <= scrollerTop + 4 || rect.top >= scrollerBottom) {
      continue
    }
    if (spanningRow && spanningRow.getBoundingClientRect().bottom > readingTargetY + 4) {
      break
    }
    if (rect.top >= scrollerTop - 4) {
      return { kind: 'row', row, offset: rect.top - scrollerTop }
    }
    spanningRow ??= row
  }
  if (!spanningRow) {
    return null
  }
  return (
    findInlineTextRangeAnchor(spanningRow, scrollerTop, scrollerBottom, readingTargetY) ?? {
      kind: 'row',
      row: spanningRow,
      offset: spanningRow.getBoundingClientRect().top - scrollerTop
    }
  )
}

/** Release locked column width while compensating vertical scroll anchor (whole-row or inline Range) and clearing glide offset. */
export function unlockColumnsWithScrollAnchor(columns: Iterable<HTMLElement>): void {
  const snapshots = Array.from(columns, (col) => {
    const beforeLeft = col.isConnected ? col.getBoundingClientRect().left : 0
    const hadGlideTransform = col.hasAttribute('data-orca-anim-glide-x')
    const scroller = col.isConnected ? findChatScroller(col) : null
    const maxScroll = scroller ? Math.max(0, scroller.scrollHeight - scroller.clientHeight) : 0
    const wasAtBottom =
      scroller !== null &&
      maxScroll > 0 &&
      maxScroll - scroller.scrollTop <= BOTTOM_FOLLOW_TOLERANCE_PX
    const anchor = scroller && !wasAtBottom ? findVisibleAnchor(scroller, col) : null
    return { column: col, scroller, wasAtBottom, anchor, beforeLeft, hadGlideTransform }
  })

  for (const snap of snapshots) {
    snap.column.style.removeProperty('--orca-anim-locked-width')
    snap.column.removeAttribute('data-orca-anim-width-locked')
    if (snap.hadGlideTransform) {
      snap.column.removeAttribute('data-orca-anim-glide-x')
      snap.column.style.removeProperty('transform')
    }
  }

  const reducedMotion =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  for (const { column, scroller, wasAtBottom, anchor, beforeLeft } of snapshots) {
    if (!column.isConnected) {
      continue
    }
    if (scroller?.isConnected) {
      if (wasAtBottom) {
        scroller.scrollTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
      } else if (anchor) {
        const scrollerTop = scroller.getBoundingClientRect().top
        const rect =
          anchor.kind === 'range'
            ? anchor.range.getBoundingClientRect()
            : anchor.row.isConnected
              ? anchor.row.getBoundingClientRect()
              : null
        const nextOffset =
          rect && (anchor.kind === 'row' || rect.height > 0) ? rect.top - scrollerTop : null
        if (nextOffset !== null && Math.abs(nextOffset - anchor.offset) >= 0.5) {
          const nextMax = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
          scroller.scrollTop = Math.max(
            0,
            Math.min(nextMax, scroller.scrollTop + nextOffset - anchor.offset)
          )
        }
      }
    }
    if (!reducedMotion && typeof column.animate === 'function') {
      const dx = column.getBoundingClientRect().left - beforeLeft
      if (Math.abs(dx) >= 1 && Math.abs(dx) <= 160) {
        column.animate(
          [
            { transform: `translate3d(${(-dx).toFixed(2)}px, 0, 0)` },
            { transform: 'translate3d(0, 0, 0)' }
          ],
          { duration: 130, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
        )
      }
    }
  }
}

function lockVisibleChatColumns(): void {
  if (lockedColumns.size > 0) {
    return
  }
  const widths: [HTMLElement, number][] = []
  for (const col of document.querySelectorAll<HTMLElement>(
    '[data-native-chat-transcript-column]'
  )) {
    const width = col.getBoundingClientRect().width
    if (width > 0) {
      widths.push([col, width])
    }
  }
  for (const [col, width] of widths) {
    col.style.setProperty('--orca-anim-locked-width', `${width.toFixed(1)}px`)
    col.setAttribute('data-orca-anim-width-locked', 'true')
    lockedColumns.add(col)
  }
}

function maybeUnlockChatColumns(): void {
  if (chatLockHolders.size === 0 && lockedColumns.size > 0) {
    const toUnlock = Array.from(lockedColumns)
    lockedColumns.clear()
    unlockColumnsWithScrollAnchor(toUnlock)
  }
}

export function isSidebarAnimationInFlight(): boolean {
  return activeTokens.left.size > 0 || activeTokens.right.size > 0
}

export function onSidebarAnimationSettled(listener: () => void): () => void {
  settleListeners.add(listener)
  return () => {
    settleListeners.delete(listener)
  }
}

export type SidebarFlightHandle = {
  release: () => void
  releaseChatWidthLock: () => void
  ensureChatWidthLock: () => void
}

export function beginSidebarAnimationFlight(side: SidebarFlightSide): SidebarFlightHandle {
  const token = Symbol(side)
  activeTokens[side].add(token)
  chatLockHolders.add(token)
  lockVisibleChatColumns()
  if (side === 'right') {
    document.documentElement.setAttribute('data-right-sidebar-animating', 'true')
  }
  let released = false
  return {
    releaseChatWidthLock() {
      if (chatLockHolders.delete(token)) {
        maybeUnlockChatColumns()
      }
    },
    ensureChatWidthLock() {
      if (!released && !chatLockHolders.has(token)) {
        chatLockHolders.add(token)
        lockVisibleChatColumns()
      }
    },
    release() {
      if (released) {
        return
      }
      released = true
      chatLockHolders.delete(token)
      maybeUnlockChatColumns()
      if (!activeTokens[side].delete(token)) {
        return
      }
      if (side === 'right' && activeTokens.right.size === 0) {
        document.documentElement.removeAttribute('data-right-sidebar-animating')
      }
      if (!isSidebarAnimationInFlight()) {
        for (const listener of settleListeners) {
          listener()
        }
      }
    }
  }
}
