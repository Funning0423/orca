const ZWSP_RE = /^[\u200b\ufeff]*$/
const BLOCK_TAG_RE = /^(P|DIV|BLOCKQUOTE|UL|OL|LI|PRE|H[1-6]|HR)$/i

export type ComposerCaretBox = {
  left: number
  top: number
  height: number
}

export function snapCaretDevicePx(value: number, dpr: number): number {
  const safeDpr = Number.isFinite(dpr) && dpr > 0 ? Math.min(4, dpr) : 1
  return Math.round(value * safeDpr) / safeDpr
}

function isElementNode(node: Node | null | undefined): node is HTMLElement {
  return node?.nodeType === Node.ELEMENT_NODE
}

function isTextNode(node: Node | null | undefined): node is Text {
  return node?.nodeType === Node.TEXT_NODE
}

function isBrNode(node: Node | null | undefined): boolean {
  return node?.nodeName === 'BR'
}

function isDecoratorElement(node: Node | null | undefined): node is HTMLElement {
  return (
    isElementNode(node) &&
    !isBrNode(node) &&
    (node.getAttribute('contenteditable') === 'false' ||
      node.hasAttribute('data-node-view-wrapper'))
  )
}

function isBlockElement(node: Node | null | undefined): boolean {
  return isElementNode(node) && BLOCK_TAG_RE.test(node.nodeName)
}

function isValidRect(rect: DOMRect | null | undefined, checkRight = false): rect is DOMRect {
  return Boolean(
    rect && rect.height > 0 && ((checkRight ? rect.right : rect.left) > 0 || rect.top > 0)
  )
}

function getLastValidElementRect(element: HTMLElement): DOMRect | null {
  const rects = element.getClientRects()
  for (let i = rects.length - 1; i >= 0; i--) {
    const r = rects.item(i)
    if (r && r.height > 0 && r.width > 0 && r.right > 0) {
      return r
    }
  }
  const box = element.getBoundingClientRect()
  return box.height > 0 && box.width > 0 && box.right > 0 ? box : null
}

function getRangeLastRect(range: Range): DOMRect | null {
  const rects = range.getClientRects()
  if (rects.length > 0) {
    return rects.item(rects.length - 1)
  }
  return range.getBoundingClientRect()
}

function measureEditorFallback(editor: HTMLElement): ComposerCaretBox {
  const edRect = editor.getBoundingClientRect()
  const cs = window.getComputedStyle(editor)
  const fontSize = Number.parseFloat(cs.fontSize) || 14
  const lineHeight = Number.parseFloat(cs.lineHeight) || fontSize * 1.55
  const padLeft = Number.parseFloat(cs.paddingLeft) || 8
  const padTop = Number.parseFloat(cs.paddingTop) || 4
  const glyphHeight = Math.max(16, Math.min(24, Math.round(fontSize * 1.32)))
  const topOffset = Math.max(0, Math.round((lineHeight - glyphHeight) / 2))
  return {
    left: edRect.left + padLeft,
    top: edRect.top + padTop + topOffset,
    height: glyphHeight
  }
}

export function measureComposerCaretBox(
  editor: HTMLElement,
  range: Range
): ComposerCaretBox | null {
  const edRect = editor.getBoundingClientRect()
  if (edRect.width <= 0 || edRect.height <= 0) {
    return null
  }
  const fallback = measureEditorFallback(editor)
  const glyphHeight = fallback.height

  const clampVisible = (left: number, top: number, height: number): ComposerCaretBox | null => {
    const h = Math.max(15, Math.min(28, height || glyphHeight))
    if (
      editor.scrollHeight > editor.clientHeight + 2 &&
      (top < edRect.top - 4 || top + h > edRect.bottom + 6)
    ) {
      return null
    }
    return { left, top, height: h }
  }

  const boxAfterElement = (rect: DOMRect): ComposerCaretBox | null => {
    const h = Math.min(glyphHeight, rect.height || glyphHeight)
    return clampVisible(rect.right + 1, rect.top + Math.max(0, (rect.height - h) / 2), h)
  }

  const sc = range.startContainer
  const so = range.startOffset
  const scIsEl = isElementNode(sc)

  // Guard 1: Caret inside or immediately after an inline chip aligns cleanly to its right edge.
  const hostEl = scIsEl ? sc : sc.parentElement
  const chip = hostEl?.closest<HTMLElement>('[contenteditable="false"], [data-node-view-wrapper]')
  if (chip && chip !== editor && editor.contains(chip)) {
    const chipRect = getLastValidElementRect(chip)
    if (chipRect) {
      return boxAfterElement(chipRect)
    }
  }

  const prevChild = scIsEl && so > 0 ? sc.childNodes[so - 1] : null
  const rangeRect = getRangeLastRect(range)
  if (prevChild && isDecoratorElement(prevChild)) {
    const prevRect = getLastValidElementRect(prevChild)
    if (prevRect && !(isValidRect(rangeRect) && rangeRect.top >= prevRect.bottom - 2)) {
      return boxAfterElement(prevRect)
    }
  }

  // Guard 2: Valid collapsed range rect, guarding against false left-shift after inline chips.
  if (isValidRect(rangeRect)) {
    if (so === 0 || (isTextNode(sc) && ZWSP_RE.test(sc.data))) {
      const prevSib = sc.previousSibling
      if (prevSib && isDecoratorElement(prevSib)) {
        const prevRect = getLastValidElementRect(prevSib)
        if (
          prevRect &&
          Math.abs(rangeRect.top - prevRect.top) < Math.max(glyphHeight, prevRect.height) &&
          rangeRect.left < prevRect.right - 2
        ) {
          return clampVisible(prevRect.right + 1, rangeRect.top, rangeRect.height)
        }
      }
    }
    return clampVisible(rangeRect.left, rangeRect.top, rangeRect.height)
  }

  // Guard 3: Empty paragraph / <br> line break placement.
  const brCandidate = isBrNode(sc)
    ? sc
    : scIsEl && isBrNode(sc.childNodes[so])
      ? sc.childNodes[so]
      : scIsEl && so > 0 && isBrNode(sc.childNodes[so - 1])
        ? sc.childNodes[so - 1]
        : null
  if (brCandidate && isElementNode(brCandidate)) {
    const brRect = brCandidate.getBoundingClientRect()
    if (isValidRect(brRect)) {
      return clampVisible(brRect.left, brRect.top, brRect.height)
    }
  }

  if (scIsEl && sc !== editor && isBlockElement(sc)) {
    const blockRect = sc.getBoundingClientRect()
    if (isValidRect(blockRect)) {
      const top = blockRect.top + Math.max(0, (blockRect.height - glyphHeight) / 2)
      return clampVisible(blockRect.left, top, glyphHeight)
    }
  }

  return clampVisible(fallback.left, fallback.top, fallback.height)
}
