const readingLines = new WeakMap<HTMLElement, { range: Range; top: number }>()

export type ReadingAnchor = { block: HTMLElement; range: Range }
type ReadingPosition = (() => void) & { anchor?: ReadingAnchor; pinned?: boolean }
export const readingBlockSelector = 'h1,h2,h3,h4,h5,h6,p,li,pre'

function readLine(range: Range): DOMRect | undefined {
  return range.startContainer instanceof Text && range.startContainer.isConnected
    ? range.getClientRects()[0]
    : undefined
}

function containsGuide(rect: DOMRect, guide: number): boolean {
  return rect.top - 1 <= guide && rect.bottom >= guide
}

function captureCaretGlyph(anchor: HTMLElement, bounds: DOMRect, guide: number): Range | undefined {
  const direction = getComputedStyle(anchor).direction
  const trailingEdge = direction === 'rtl' ? bounds.left + 1 : bounds.right - 1
  const caret = document.caretPositionFromPoint?.(trailingEdge, guide + 1)
  if (!(caret?.offsetNode instanceof Text) || !anchor.contains(caret.offsetNode)) {
    return undefined
  }
  const walk = document.createTreeWalker(anchor, NodeFilter.SHOW_TEXT)
  walk.currentNode = caret.offsetNode
  let text = caret.offsetNode
  let end = text.data.slice(0, caret.offset).trimEnd().length
  while (!end) {
    const previous = walk.previousNode()
    if (!(previous instanceof Text)) {
      return undefined
    }
    text = previous
    end = text.data.trimEnd().length
  }
  // A glyph at the end of the reading line stays identifiable across an inline markup boundary.
  const range = document.createRange()
  range.setStart(text, end - 1)
  range.setEnd(text, end)
  const rect = readLine(range)
  return rect && containsGuide(rect, guide) ? range : undefined
}

function captureReadingLine(
  anchor: HTMLElement,
  bounds: DOMRect,
  guide: number
): Range | undefined {
  const caret = captureCaretGlyph(anchor, bounds, guide)
  if (caret) {
    return caret
  }
  // The line's ink can end well before the hit-test edge in a narrow pane.
  const walk = document.createTreeWalker(anchor, NodeFilter.SHOW_TEXT)
  const fragment = document.createRange()
  let found: Range | undefined
  for (let node = walk.nextNode(); node instanceof Text; node = walk.nextNode()) {
    fragment.selectNodeContents(node)
    if (!Array.from(fragment.getClientRects()).some((rect) => containsGuide(rect, guide))) {
      continue
    }
    let start = 0
    let end = node.data.trimEnd().length
    while (start < end) {
      const middle = Math.floor((start + end) / 2)
      fragment.setStart(node, middle)
      fragment.setEnd(node, middle + 1)
      const rect = readLine(fragment)
      if (rect && rect.top - 1 <= guide) {
        start = middle + 1
        if (containsGuide(rect, guide) && rect.width && node.data[middle].trim()) {
          found = fragment.cloneRange()
        }
      } else {
        end = middle
      }
    }
  }
  return found
}

export function captureReadingPosition(
  scroller: HTMLElement,
  row: HTMLElement | undefined,
  guide: number,
  visibleBlock?: HTMLElement
): ReadingPosition {
  if (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= 1) {
    readingLines.delete(scroller)
    const pin: ReadingPosition = () => {
      scroller.scrollTop = scroller.scrollHeight
    }
    pin.pinned = true
    return pin
  }
  const anchor =
    visibleBlock ??
    (row &&
      (Array.from(row.querySelectorAll<HTMLElement>(readingBlockSelector)).find(
        (el) => el.getBoundingClientRect().bottom > guide
      ) ??
        row))
  const bounds = anchor?.getBoundingClientRect()
  let reading = readingLines.get(scroller)
  const previous = reading && readLine(reading.range)
  if (
    !reading ||
    !previous ||
    Math.abs(previous.top - reading.top) > 1 ||
    !row?.contains(reading.range.startContainer)
  ) {
    const range =
      anchor && bounds && bounds.top <= guide
        ? captureReadingLine(anchor, bounds, guide)
        : undefined
    reading = undefined
    readingLines.delete(scroller)
    if (range) {
      const line = readLine(range)
      if (line) {
        reading = { range, top: line.top }
        readingLines.set(scroller, reading)
      }
    }
  }
  const blockTop = bounds?.top ?? 0
  const anchoredBlock = reading?.range.startContainer.parentElement?.closest<HTMLElement>(
    '.native-chat-markdown :is(p, li)'
  )
  const restore: ReadingPosition = () => {
    if (anchor?.isConnected) {
      const line = reading && readLine(reading.range)
      const delta =
        line && reading ? line.top - reading.top : anchor.getBoundingClientRect().top - blockTop
      if (Math.abs(delta) >= 0.5 / (window.devicePixelRatio || 1)) {
        scroller.scrollTop += delta
      }
    }
  }
  if (reading && anchoredBlock && !anchoredBlock.querySelector('p, li, pre, table')) {
    restore.anchor = { block: anchoredBlock, range: reading.range }
  }
  return restore
}
