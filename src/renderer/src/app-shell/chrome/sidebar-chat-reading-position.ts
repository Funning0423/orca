type VisibleAnchor =
  | { kind: 'row'; row: HTMLElement; offset: number }
  | { kind: 'range'; range: Range; offset: number }
export const CHAT_ROW_SELECTOR = '[data-native-chat-row-key]'
const BOTTOM_TOLERANCE_PX = 8
const CARET_Y_STEPS = [0, 4, 8, 14, 22] as const

function makeGlyphRange(doc: Document, node: Text, offset: number) {
  const text = node.data
  if (!text.length) {
    return null
  }
  const start = Math.max(0, Math.min(text.length - 1, offset))
  let idx = /\s/.test(text[start]) ? -1 : start
  for (let d = 1; idx < 0 && (start + d < text.length || start - d >= 0); d += 1) {
    idx =
      start + d < text.length && !/\s/.test(text[start + d])
        ? start + d
        : start - d >= 0 && !/\s/.test(text[start - d])
          ? start - d
          : -1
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
          const hitY =
            g &&
            g.rect.bottom > sTop + 2 &&
            g.rect.top < sBottom &&
            (dy === 0
              ? g.rect.top <= targetY + 2 && g.rect.bottom > targetY
              : g.rect.top >= targetY - 2 && g.rect.top <= py + 2 && g.rect.bottom > py)
          if (g && hitY) {
            return { kind: 'range' as const, range: g.range, offset: g.rect.top - sTop }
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

export function captureReadingPosition(scroller: HTMLElement, column: HTMLElement): () => void {
  const max = scroller.scrollHeight - scroller.clientHeight
  const atBottom = max > 0 && max - scroller.scrollTop <= BOTTOM_TOLERANCE_PX
  const anchor = atBottom ? null : findVisibleAnchor(scroller, column)
  return () => {
    if (!scroller.isConnected) {
      return
    }
    if (atBottom) {
      scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight
    } else if (anchor) {
      const source = anchor.kind === 'range' ? anchor.range : anchor.row
      const rect = source.getBoundingClientRect()
      const delta = rect.top - scroller.getBoundingClientRect().top - anchor.offset
      if (rect.height > 0 && Math.abs(delta) >= 0.5) {
        scroller.scrollTop += delta
      }
    }
  }
}
