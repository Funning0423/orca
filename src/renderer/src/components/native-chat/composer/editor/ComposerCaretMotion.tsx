import { useEffect, useRef } from 'react'

/** A brief interpolation between same-line insertions. Chromium draws the caret at all other times. */
export function ComposerCaretMotion(): React.JSX.Element {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const caret = ref.current
    const card = caret?.parentElement
    if (!caret || !card) {
      return
    }
    if (typeof window.matchMedia !== 'function') {
      return
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)')
    let previous: DOMRect | null = null
    let animation: Animation | null = null
    let composing = false
    let frame = 0
    let typing = false
    const reset = (): void => {
      animation?.cancel()
      animation = null
      previous = null
      typing = false
      cancelAnimationFrame(frame)
      frame = 0
      delete card.dataset.caretMoving
    }
    const measure = (): void => {
      frame = 0
      const editor = document.activeElement
      const selection = window.getSelection()
      if (
        reduced.matches ||
        composing ||
        !editor?.matches('[contenteditable=true]') ||
        !card.contains(editor) ||
        !selection?.rangeCount ||
        !selection.isCollapsed ||
        !editor.contains(selection.anchorNode)
      ) {
        reset()
        return
      }
      const rect = selection.getRangeAt(0).getBoundingClientRect()
      const viewport = editor.getBoundingClientRect()
      const from = previous
      previous = rect
      const moved = typing
      typing = false
      if (!rect.height || rect.top < viewport.top || rect.bottom > viewport.bottom + 1) {
        reset()
        return
      }
      if (
        !moved ||
        !from ||
        !from.height ||
        Math.abs(rect.top - from.top) > 1 ||
        Math.abs(rect.x - from.x) > 72 ||
        rect.x === from.x
      ) {
        return
      }
      const box = card.getBoundingClientRect()
      const dx = from.x - rect.x
      animation?.cancel()
      caret.style.left = `${rect.x - box.left - card.clientLeft}px`
      caret.style.top = `${rect.y - box.top - card.clientTop}px`
      caret.style.height = `${rect.height}px`
      card.dataset.caretMoving = ''
      animation = caret.animate(
        [{ transform: `translateX(${dx}px)` }, { transform: 'translateX(0)' }],
        { duration: 110, easing: 'cubic-bezier(.18,.84,.32,1)' }
      )
      animation.onfinish = () => {
        delete card.dataset.caretMoving
      }
    }
    const schedule = (): void => {
      if (!frame) {
        frame = requestAnimationFrame(measure)
      }
    }
    const input = (event: Event): void => {
      typing = event instanceof InputEvent && event.inputType === 'insertText'
      schedule()
    }
    const begin = (): void => {
      composing = true
      reset()
    }
    const end = (): void => {
      composing = false
      reset()
      schedule()
    }
    document.addEventListener('selectionchange', schedule)
    card.addEventListener('input', input)
    card.addEventListener('compositionstart', begin)
    card.addEventListener('compositionend', end)
    card.addEventListener('focusout', reset)
    card.addEventListener('pointerdown', reset)
    card.addEventListener('keydown', resetNavigation)
    function resetNavigation(event: KeyboardEvent): void {
      if (event.key.length > 1) {
        reset()
      }
    }
    card.addEventListener('scroll', reset, true)
    window.addEventListener('resize', reset)
    reduced.addEventListener?.('change', reset)
    return () => {
      document.removeEventListener('selectionchange', schedule)
      card.removeEventListener('input', input)
      card.removeEventListener('compositionstart', begin)
      card.removeEventListener('compositionend', end)
      card.removeEventListener('focusout', reset)
      card.removeEventListener('pointerdown', reset)
      card.removeEventListener('keydown', resetNavigation)
      card.removeEventListener('scroll', reset, true)
      window.removeEventListener('resize', reset)
      reduced.removeEventListener?.('change', reset)
      reset()
    }
  }, [])
  return <span aria-hidden ref={ref} data-composer-motion-caret="" />
}
