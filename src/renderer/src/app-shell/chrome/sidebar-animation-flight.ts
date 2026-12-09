export type SidebarFlightSide = 'left' | 'right'
type VisibleAnchor =
  | { kind: 'row'; row: HTMLElement; offset: number }
  | { kind: 'range'; range: Range; offset: number }
const activeTokens: Record<SidebarFlightSide, Set<symbol>> = { left: new Set(), right: new Set() }
const chatLockHolders = new Set<symbol>()
const lockedColumns = new Set<HTMLElement>()
const settleListeners = new Set<() => void>()
let settleRafId: number | null = null
const CHAT_ROW_SELECTOR = '[data-native-chat-row-key]'
const BOTTOM_TOLERANCE_PX = 8
const CARET_Y_STEPS = [0, 4, 8, 14, 22] as const

function findChatScroller(column: HTMLElement): HTMLElement | null {
  for (
    let el = column.parentElement;
    el && el !== document.documentElement;
    el = el.parentElement
  ) {
    if (/(auto|scroll|overlay)/.test(getComputedStyle(el).overflowY) && el.clientHeight > 0) {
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
  let idx = /\s/.test(text[start]) ? -1 : start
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

function findInlineTextRangeAnchor(
  row: HTMLElement,
  sTop: number,
  sBottom: number,
  targetY: number
) {
  const doc = row.ownerDocument
  if (!doc || typeof doc.createRange !== 'function') {
    return null
  }
  if (typeof doc.caretRangeFromPoint === 'function') {
    const r = row.getBoundingClientRect()
    const xs = [
      r.left + Math.min(8, r.width),
      r.left + Math.min(48, r.width * 0.25),
      r.left + r.width * 0.5
    ]
    for (const dy of CARET_Y_STEPS) {
      const py = targetY + dy
      if (py >= sBottom) {
        break
      }
      for (const x of xs) {
        const hit = doc.caretRangeFromPoint(x, py)
        const tc = hit?.startContainer
        if (hit && tc instanceof Text && row.contains(tc)) {
          const g = makeGlyphRange(doc, tc, hit.startOffset)
          if (g && g.rect.bottom > sTop + 2 && g.rect.top < sBottom) {
            const hitY =
              dy === 0
                ? g.rect.top <= targetY + 2 && g.rect.bottom > targetY
                : g.rect.top >= targetY - 2 && g.rect.top <= py + 2 && g.rect.bottom > py
            if (hitY) {
              return { kind: 'range' as const, range: g.range, offset: g.rect.top - sTop }
            }
          }
        }
      }
    }
  }
  let fallback: { kind: 'range'; range: Range; offset: number } | null = null
  if (typeof doc.createTreeWalker === 'function') {
    const walker = doc.createTreeWalker(row, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node instanceof Text && node.data.trim().length > 0) {
        const nr = doc.createRange()
        nr.selectNodeContents(node)
        const nRect = nr.getBoundingClientRect()
        if (nRect.height > 0 && nRect.bottom > sTop + 2 && nRect.top < sBottom) {
          let lo = 0
          let hi = node.data.length - 1
          let best: ReturnType<typeof makeGlyphRange> = null
          while (lo < hi) {
            const mid = (lo + hi) >> 1
            const p = makeGlyphRange(doc, node, mid)
            if (!p || p.idx > hi || p.idx < lo) {
              break
            }
            if (p.rect.bottom > targetY) {
              best = !best || p.idx < best.idx ? p : best
              hi = Math.min(mid, p.idx)
            } else if (p.idx >= hi) {
              break
            } else {
              lo = Math.max(mid + 1, p.idx + 1)
            }
          }
          const atLo = makeGlyphRange(doc, node, lo)
          const g =
            atLo && atLo.rect.bottom > targetY && (!best || atLo.idx <= best.idx)
              ? atLo
              : (best ?? atLo)
          if (g && g.rect.bottom > sTop + 2 && g.rect.top < sBottom) {
            const cand = { kind: 'range' as const, range: g.range, offset: g.rect.top - sTop }
            if (g.rect.bottom > targetY) {
              return cand
            }
            fallback = !fallback || g.rect.top > sTop + fallback.offset ? cand : fallback
          }
        }
      }
    }
  }
  return fallback
}

function findVisibleAnchor(scroller: HTMLElement, column: HTMLElement): VisibleAnchor | null {
  const { top: sTop, bottom: sBottom } = scroller.getBoundingClientRect()
  const targetY = sTop + Math.min(44, Math.max(8, Math.floor(scroller.clientHeight * 0.16)))
  let spanning: HTMLElement | null = null
  for (const row of column.querySelectorAll<HTMLElement>(CHAT_ROW_SELECTOR)) {
    const rect = row.getBoundingClientRect()
    if (rect.height > 0 && rect.bottom > sTop + 4 && rect.top < sBottom) {
      if (spanning && spanning.getBoundingClientRect().bottom > targetY + 4) {
        break
      }
      if (rect.top >= sTop - 4) {
        return { kind: 'row', row, offset: rect.top - sTop }
      }
      spanning ??= row
    }
  }
  return spanning
    ? (findInlineTextRangeAnchor(spanning, sTop, sBottom, targetY) ?? {
        kind: 'row',
        row: spanning,
        offset: spanning.getBoundingClientRect().top - sTop
      })
    : null
}

/** Release locked column width while compensating vertical scroll anchor and clearing glide offset. */
export function unlockColumnsWithScrollAnchor(columns: Iterable<HTMLElement>): void {
  const snaps = Array.from(columns, (col) => {
    const beforeLeft = col.isConnected ? col.getBoundingClientRect().left : 0
    const scroller = col.isConnected ? findChatScroller(col) : null
    const maxS = scroller ? Math.max(0, scroller.scrollHeight - scroller.clientHeight) : 0
    const atBottom =
      scroller !== null && maxS > 0 && maxS - scroller.scrollTop <= BOTTOM_TOLERANCE_PX
    const anchor = scroller && !atBottom ? findVisibleAnchor(scroller, col) : null
    return { col, scroller, atBottom, anchor, beforeLeft }
  })
  for (const { col } of snaps) {
    col.style.removeProperty('--orca-anim-locked-width')
    col.removeAttribute('data-orca-anim-width-locked')
    if (col.hasAttribute('data-orca-anim-glide-x')) {
      col.removeAttribute('data-orca-anim-glide-x')
      col.style.removeProperty('transform')
    }
  }
  const reduced =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  for (const { col, scroller, atBottom, anchor, beforeLeft } of snaps) {
    if (!col.isConnected) {
      continue
    }
    if (scroller?.isConnected) {
      if (atBottom) {
        scroller.scrollTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
      } else if (anchor) {
        const sTop = scroller.getBoundingClientRect().top
        const src =
          anchor.kind === 'range' ? anchor.range : anchor.row.isConnected ? anchor.row : null
        const r = src?.getBoundingClientRect() ?? null
        const nextOff = r && (anchor.kind === 'row' || r.height > 0) ? r.top - sTop : null
        if (nextOff !== null && Math.abs(nextOff - anchor.offset) >= 0.5) {
          const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
          scroller.scrollTop = Math.max(
            0,
            Math.min(max, scroller.scrollTop + nextOff - anchor.offset)
          )
        }
      }
    }
    const dx =
      !reduced && typeof col.animate === 'function'
        ? col.getBoundingClientRect().left - beforeLeft
        : 0
    if (Math.abs(dx) >= 1 && Math.abs(dx) <= 160) {
      const fx = (-dx).toFixed(2)
      const kf = [
        { transform: `translate3d(${fx}px, 0, 0)` },
        { transform: 'translate3d(0, 0, 0)' }
      ]
      col.animate(kf, { duration: 130, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' })
    }
  }
}

function lockVisibleChatColumns(premeasured?: readonly [HTMLElement, number][]): void {
  if (lockedColumns.size > 0) {
    return
  }
  const els = document.querySelectorAll<HTMLElement>('[data-native-chat-transcript-column]')
  const cols =
    premeasured ??
    Array.from(els, (c): [HTMLElement, number] => [c, c.getBoundingClientRect().width])
  for (const [col, w] of cols) {
    if (col.isConnected && w > 0) {
      col.style.setProperty('--orca-anim-locked-width', `${w.toFixed(1)}px`)
      col.setAttribute('data-orca-anim-width-locked', 'true')
      lockedColumns.add(col)
    }
  }
}

function maybeUnlockChatColumns(): void {
  if (chatLockHolders.size === 0 && lockedColumns.size > 0) {
    const list = Array.from(lockedColumns)
    lockedColumns.clear()
    unlockColumnsWithScrollAnchor(list)
  }
}

export const isSidebarAnimationInFlight = (): boolean =>
  activeTokens.left.size > 0 || activeTokens.right.size > 0

export function onSidebarAnimationSettled(listener: () => void): () => void {
  settleListeners.add(listener)
  return () => {
    settleListeners.delete(listener)
  }
}

export type SidebarFlightHandle = {
  release: () => void
  releaseChatWidthLock: () => void
  ensureChatWidthLock: (premeasured?: readonly [HTMLElement, number][]) => void
}

export function beginSidebarAnimationFlight(
  side: SidebarFlightSide,
  premeasured?: readonly [HTMLElement, number][]
): SidebarFlightHandle {
  if (settleRafId !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(settleRafId)
    settleRafId = null
  }
  const token = Symbol(side)
  activeTokens[side].add(token)
  chatLockHolders.add(token)
  lockVisibleChatColumns(premeasured)
  if (side === 'right') {
    document.documentElement.setAttribute('data-right-sidebar-animating', 'true')
  }
  let released = false
  const flushSettled = (): void => {
    settleRafId = null
    if (!isSidebarAnimationInFlight()) {
      settleListeners.forEach((fn) => fn())
    }
  }
  return {
    releaseChatWidthLock() {
      if (chatLockHolders.delete(token)) {
        maybeUnlockChatColumns()
      }
    },
    ensureChatWidthLock(nextWidths?: readonly [HTMLElement, number][]) {
      if (!released && !chatLockHolders.has(token)) {
        chatLockHolders.add(token)
        lockVisibleChatColumns(nextWidths)
      }
    },
    release() {
      if (released || !activeTokens[side].delete(token)) {
        return
      }
      released = true
      chatLockHolders.delete(token)
      maybeUnlockChatColumns()
      if (side === 'right' && activeTokens.right.size === 0) {
        document.documentElement.removeAttribute('data-right-sidebar-animating')
      }
      if (!isSidebarAnimationInFlight() && settleRafId === null) {
        const raf = typeof window !== 'undefined' ? window.requestAnimationFrame : undefined
        settleRafId = raf ? raf(flushSettled) : (flushSettled(), null)
      }
    }
  }
}
