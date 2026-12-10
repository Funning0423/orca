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
    const sizes = new Map<HTMLElement, number>()
    for (const entry of entries) {
      const bubble = entry.target.parentElement
      if (!bubble) {
        continue
      }
      let padding = paddingByBubble.get(bubble)
      if (padding === undefined) {
        const style = getComputedStyle(bubble)
        padding =
          Number.parseFloat(style.paddingBlockStart) +
          Number.parseFloat(style.paddingBlockEnd) +
          Number.parseFloat(style.borderBlockStartWidth) +
          Number.parseFloat(style.borderBlockEndWidth)
        paddingByBubble.set(bubble, padding)
      }
      sizes.set(bubble, entry.contentRect.height + padding)
    }
    for (const [bubble, height] of sizes) {
      owners.set(bubble, owner)
      bubble.style.blockSize = `${height}px`
      bubble.setAttribute('data-chat-bubble-rewrapping', '')
    }
  })
  for (const content of contents) {
    observer.observe(content)
  }
  return () => {
    observer.disconnect()
    for (const bubble of paddingByBubble.keys()) {
      bubble.style.removeProperty('block-size')
    }
    // Allow the last wrap to reach its intrinsic height, including when a second flight takes over.
    for (const bubble of paddingByBubble.keys()) {
      const transitions = bubble.getAnimations().filter((a) => a instanceof CSSTransition)
      void Promise.allSettled(transitions.map((a) => a.finished)).then(() => {
        if (owners.get(bubble) === owner) {
          bubble.removeAttribute('data-chat-bubble-rewrapping')
          owners.delete(bubble)
        }
      })
    }
  }
}
