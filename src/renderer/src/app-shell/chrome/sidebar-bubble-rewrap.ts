import { OFFSCREEN_ROW_ATTRIBUTE } from '@/lib/window-activity/offscreen-animation-pause'
import { CHAT_ROW_SELECTOR } from './sidebar-chat-reading-position'

const owners = new WeakMap<HTMLElement, symbol>()

// The outer bubble keeps its painted height while the inner text chooses its new line breaks.
export function smoothBubbleRewrap(column: HTMLElement): () => void {
  const contents = column.querySelectorAll<HTMLElement>(
    `${CHAT_ROW_SELECTOR}:not([${OFFSCREEN_ROW_ATTRIBUTE}]) [data-chat-bubble-content]`
  )
  if (!contents.length || !globalThis.CSS?.supports('interpolate-size', 'allow-keywords')) {
    return () => {}
  }
  const owner = Symbol()
  const paddingByBubble = new Map<HTMLElement, number>()
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const bubble = entry.target.parentElement
      const padding = bubble && paddingByBubble.get(bubble)
      if (bubble && typeof padding === 'number') {
        if (owners.get(bubble) !== owner) {
          owners.set(bubble, owner)
          bubble.setAttribute('data-chat-bubble-rewrapping', '')
        }
        bubble.style.blockSize = `${entry.contentRect.height + padding}px`
      }
    }
  })
  // Read the insets with the reading anchor, before activating the moving materials.
  for (const content of contents) {
    const bubble = content.parentElement
    if (bubble) {
      const style = getComputedStyle(bubble)
      paddingByBubble.set(
        bubble,
        Number.parseFloat(style.paddingBlockStart) +
          Number.parseFloat(style.paddingBlockEnd) +
          Number.parseFloat(style.borderBlockStartWidth) +
          Number.parseFloat(style.borderBlockEndWidth)
      )
      observer.observe(content)
    }
  }
  return () => {
    observer.disconnect()
    for (const bubble of paddingByBubble.keys()) {
      bubble.style.removeProperty('block-size')
    }
    // Allow the last wrap to reach its intrinsic height, including when a second flight takes over.
    requestAnimationFrame(() => {
      for (const bubble of paddingByBubble.keys()) {
        const transitions = bubble.getAnimations().filter((a) => a instanceof CSSTransition)
        void Promise.allSettled(transitions.map((a) => a.finished)).then(() => {
          if (owners.get(bubble) === owner) {
            bubble.removeAttribute('data-chat-bubble-rewrapping')
            owners.delete(bubble)
          }
        })
      }
    })
  }
}
