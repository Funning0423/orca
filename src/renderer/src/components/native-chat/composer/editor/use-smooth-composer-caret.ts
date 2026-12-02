import { useEffect } from 'react'
import { measureComposerCaretBox, snapCaretDevicePx } from './composer-caret-geometry'

const TYPING_HOLD_MS = 420
const MOVE_HOLD_MS = 220

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Obsidian Prism-inspired FastDOM smooth gliding typing caret & interactive prism rim tracker.
 * Separates measure and mutate phases in a single rAF without triggering React re-renders.
 */
export function useSmoothComposerCaret({
  cardRef,
  editorHostRef,
  caretRef,
  enabled,
  isComposing
}: {
  cardRef: React.RefObject<HTMLDivElement | null>
  editorHostRef: React.RefObject<HTMLDivElement | null>
  caretRef: React.RefObject<HTMLDivElement | null>
  enabled: boolean
  isComposing: () => boolean
}): void {
  useEffect(() => {
    if (!enabled || prefersReducedMotion()) {
      return
    }
    const host = editorHostRef.current
    const caret = caretRef.current
    const card = cardRef.current
    if (!host || !caret) {
      return
    }

    let rafId: number | null = null
    let prismRafId: number | null = null
    let typingTimer: number | null = null
    let pendingTyping = false
    let pendingScrollOnly = false
    let lastPos: { x: number; y: number; h: number } | null = null
    let lastBlinkHoldAt = 0
    let pendingPointer: { x: number; y: number } | null = null

    const getEditor = (): HTMLElement | null =>
      host.querySelector<HTMLElement>('[data-native-chat-prompt-editor="true"]')

    const hideCaret = (): void => {
      const editor = getEditor()
      caret.removeAttribute('data-caret-visible')
      caret.removeAttribute('data-caret-typing')
      card?.removeAttribute('data-composer-typing')
      editor?.removeAttribute('data-smooth-caret')
      lastPos = null
    }

    const runSync = (): void => {
      rafId = null
      const isTyping = pendingTyping
      const isScrollOnly = pendingScrollOnly && !pendingTyping
      pendingTyping = false
      pendingScrollOnly = false

      if (isComposing() || prefersReducedMotion()) {
        hideCaret()
        return
      }

      const editor = getEditor()
      if (!editor || editor.getAttribute('contenteditable') === 'false') {
        hideCaret()
        return
      }

      const active = document.activeElement
      const focused = active === editor || (active !== null && editor.contains(active))
      if (!focused) {
        hideCaret()
        return
      }

      const selection = document.getSelection()
      if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) {
        hideCaret()
        return
      }

      const range = selection.getRangeAt(0)
      if (!editor.contains(range.startContainer)) {
        hideCaret()
        return
      }

      // Measure phase (no DOM writes before this completes).
      const box = measureComposerCaretBox(editor, range)
      if (!box) {
        hideCaret()
        return
      }
      const hostRect = host.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const x = snapCaretDevicePx(box.left - hostRect.left - host.clientLeft + host.scrollLeft, dpr)
      const y = snapCaretDevicePx(box.top - hostRect.top - host.clientTop + host.scrollTop, dpr)
      const h = snapCaretDevicePx(box.height, dpr)

      // Mutate phase.
      const transform = `translate3d(${x}px, ${y}px, 0)`
      const heightPx = `${h}px`
      const wasVisible = caret.getAttribute('data-caret-visible') === '1'
      const moved = !lastPos || lastPos.x !== x || lastPos.y !== y

      if (!wasVisible || isScrollOnly) {
        caret.style.transition = 'none'
        caret.style.transform = transform
        caret.style.height = heightPx
        window.requestAnimationFrame(() => {
          if (caret.isConnected) {
            caret.style.transition = ''
          }
        })
      } else {
        if (moved) {
          caret.style.transform = transform
        }
        if (!lastPos || lastPos.h !== h) {
          caret.style.height = heightPx
        }
      }

      lastPos = { x, y, h }
      caret.setAttribute('data-caret-visible', '1')
      editor.setAttribute('data-smooth-caret', '1')

      const now = Date.now()
      const holdMs = isTyping
        ? TYPING_HOLD_MS
        : moved && now - lastBlinkHoldAt >= 50
          ? MOVE_HOLD_MS
          : 0
      if (holdMs > 0) {
        lastBlinkHoldAt = now
        caret.setAttribute('data-caret-typing', '1')
        if (isTyping) {
          card?.setAttribute('data-composer-typing', '1')
        }
        if (typingTimer !== null) {
          window.clearTimeout(typingTimer)
        }
        typingTimer = window.setTimeout(() => {
          typingTimer = null
          caret.removeAttribute('data-caret-typing')
          card?.removeAttribute('data-composer-typing')
        }, holdMs)
      }
    }

    const queue = (typing = false, scrollOnly = false): void => {
      if (typing) {
        pendingTyping = true
        pendingScrollOnly = false
      } else if (scrollOnly && !pendingTyping) {
        pendingScrollOnly = true
      }
      if (rafId === null) {
        rafId = window.requestAnimationFrame(runSync)
      }
    }

    const onSelectionChange = (): void => queue(false, false)
    const onInput = (): void => queue(true, false)
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!event.metaKey && !event.ctrlKey && !event.altKey) {
        queue(true, false)
      }
    }
    const onFocusIn = (): void => queue(false, false)
    const onFocusOut = (): void => hideCaret()
    const onScroll = (): void => queue(false, true)

    const onCardPointerMove = (event: PointerEvent): void => {
      if (!card || event.pointerType === 'touch') {
        return
      }
      pendingPointer = { x: event.clientX, y: event.clientY }
      if (prismRafId === null) {
        prismRafId = window.requestAnimationFrame(() => {
          prismRafId = null
          if (!card || !pendingPointer) {
            return
          }
          const rect = card.getBoundingClientRect()
          card.style.setProperty('--prism-x', `${(pendingPointer.x - rect.left).toFixed(1)}px`)
          card.style.setProperty('--prism-y', `${(pendingPointer.y - rect.top).toFixed(1)}px`)
          card.setAttribute('data-prism-hover', '1')
        })
      }
    }

    const onCardPointerLeave = (): void => {
      pendingPointer = null
      if (prismRafId !== null) {
        window.cancelAnimationFrame(prismRafId)
        prismRafId = null
      }
      card?.removeAttribute('data-prism-hover')
    }

    document.addEventListener('selectionchange', onSelectionChange)
    host.addEventListener('input', onInput)
    host.addEventListener('keydown', onKeyDown, true)
    host.addEventListener('keyup', onSelectionChange, true)
    host.addEventListener('compositionstart', onSelectionChange)
    host.addEventListener('compositionupdate', onInput)
    host.addEventListener('compositionend', onInput)
    host.addEventListener('focusin', onFocusIn)
    host.addEventListener('focusout', onFocusOut)
    host.addEventListener('scroll', onScroll, true)
    card?.addEventListener('pointermove', onCardPointerMove, { passive: true })
    card?.addEventListener('pointerleave', onCardPointerLeave, { passive: true })

    const resizeObserver =
      typeof ResizeObserver === 'function' ? new ResizeObserver(() => queue(false, true)) : null
    resizeObserver?.observe(host)

    return () => {
      document.removeEventListener('selectionchange', onSelectionChange)
      host.removeEventListener('input', onInput)
      host.removeEventListener('keydown', onKeyDown, true)
      host.removeEventListener('keyup', onSelectionChange, true)
      host.removeEventListener('compositionstart', onSelectionChange)
      host.removeEventListener('compositionupdate', onInput)
      host.removeEventListener('compositionend', onInput)
      host.removeEventListener('focusin', onFocusIn)
      host.removeEventListener('focusout', onFocusOut)
      host.removeEventListener('scroll', onScroll, true)
      card?.removeEventListener('pointermove', onCardPointerMove)
      card?.removeEventListener('pointerleave', onCardPointerLeave)
      resizeObserver?.disconnect()
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
      }
      if (prismRafId !== null) {
        window.cancelAnimationFrame(prismRafId)
      }
      if (typingTimer !== null) {
        window.clearTimeout(typingTimer)
      }
      hideCaret()
    }
  }, [cardRef, caretRef, editorHostRef, enabled, isComposing])
}
