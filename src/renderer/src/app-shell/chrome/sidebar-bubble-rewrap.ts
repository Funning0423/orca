import type { ChatFlightSource } from './sidebar-chat-flight-source'
import { readBubbleEndpoints, type SidebarDestination } from './sidebar-bubble-endpoints'

export function smoothBubbleRewrap(
  column: HTMLElement,
  source: ChatFlightSource,
  destination: SidebarDestination,
  onEdit: () => void
): () => void {
  const { initialSidebar, startWidth, items } = source
  const endpoints = readBubbleEndpoints(column, destination, initialSidebar, startWidth, items)
  if (!endpoints.length) {
    return () => {}
  }
  column.setAttribute('data-chat-reflow', '')
  const layers = items.map(({ content, visible, height, contentWidth }, i) => {
    if (!visible || Math.abs(height - endpoints[i].height) <= 2) {
      return null
    }
    const snapshot = content.cloneNode(true)
    if (!(snapshot instanceof HTMLElement)) {
      return null
    }
    snapshot.inert = true
    snapshot.setAttribute('aria-hidden', 'true')
    snapshot.setAttribute('data-chat-reflow-snapshot', '')
    for (const node of snapshot.querySelectorAll('[id]')) {
      node.removeAttribute('id')
    }
    snapshot.style.inlineSize = `${contentWidth}px`
    return snapshot
  })
  let staged = false
  const stageSnapshots = () => {
    staged = true
    for (const [i, layer] of layers.entries()) {
      if (layer) {
        items[i].content.before(layer)
      }
    }
  }
  let placed = false
  const placeLayers = () => {
    placed = true
    column.setAttribute('data-chat-reflow-interior', '')
    for (const [i, { content, bubble, bottomAligned, bottomInset }] of items.entries()) {
      const snapshot = layers[i]
      if (snapshot) {
        if (bottomAligned) {
          bubble.style.setProperty('--chat-reflow-bottom-inset', `${bottomInset}px`)
        }
        bubble.dataset.chatReflowAnchor = bottomAligned ? 'bottom' : 'top'
        if (!snapshot.parentNode) {
          content.before(snapshot)
        }
      }
      content.style.inlineSize = `${endpoints[i].width}px`
    }
  }
  const resetLayers = () => {
    if (!placed) {
      return
    }
    placed = false
    column.removeAttribute('data-chat-reflow-interior')
    column.style.removeProperty('translate')
    for (const [i, { content, bubble }] of items.entries()) {
      layers[i]?.remove()
      bubble.style.removeProperty('--chat-reflow-bottom-inset')
      delete bubble.dataset.chatReflowAnchor
      content.style.removeProperty('inline-size')
    }
  }
  let lead: Animation | undefined
  let followers: Animation[] = []
  let frame = 0
  const cancelFollowers = () => {
    for (const animation of followers) {
      animation.cancel()
    }
    followers = []
  }
  const follow = (clock: Animation, effect: KeyframeEffect) => {
    const keys = effect.getKeyframes()
    const closing = Math.abs(Number.parseFloat(String(keys[0].width)) - destination.width) < 0.5
    const options = {
      duration: Number(effect.getTiming().duration),
      easing: keys[0].easing === 'linear' ? effect.getTiming().easing : keys[0].easing,
      fill: 'both' as const
    }
    const attach = (element: HTMLElement, frames: Keyframe[]) => {
      const ordered = closing
        ? frames.toReversed().map((key) => ({ ...key, offset: 1 - Number(key.offset) }))
        : frames
      const animation = new Animation(new KeyframeEffect(element, ordered, options), clock.timeline)
      animation.playbackRate = clock.playbackRate
      animation.currentTime = clock.currentTime
      if (clock.playState !== 'paused' && clock.startTime !== null) {
        animation.startTime = clock.startTime
      }
      followers.push(animation)
    }
    const opacity = (from: number, to: number, start: number, end: number) =>
      Array.from({ length: 9 }, (_, i) => {
        const t = i / 8
        return {
          offset: start + (end - start) * t,
          opacity: from + (to - from) * t * t * (3 - 2 * t)
        }
      })
    for (const [i, item] of items.entries()) {
      const end = endpoints[i]
      if (item.width !== end.bubbleWidth || item.height !== end.height) {
        attach(item.bubble, [
          { offset: 0, inlineSize: `${item.width}px`, blockSize: `${item.height}px` },
          { offset: 1, inlineSize: `${end.bubbleWidth}px`, blockSize: `${end.height}px` }
        ])
      }
      const old = layers[i]
      if (old) {
        attach(old, [
          { offset: 0, opacity: 1 },
          ...opacity(1, 0, 0.14, 0.45),
          { offset: 1, opacity: 0 }
        ])
        attach(item.content, [
          { offset: 0, opacity: 0 },
          ...opacity(0, 1, 0.38, 0.78),
          { offset: 1, opacity: 1 }
        ])
      }
    }
  }
  const sync = () => {
    lead ??= destination.element
      .getAnimations()
      .find(
        (a) => a.effect instanceof KeyframeEffect && a.effect.getKeyframes().some((f) => f.width)
      )
    if (lead?.effect instanceof KeyframeEffect) {
      const progress = lead.effect.getComputedTiming().progress ?? 0
      if (progress > 0 && progress < 1) {
        if (!placed) {
          placeLayers()
          follow(lead, lead.effect)
        }
        if (lead.playState === 'paused') {
          for (const animation of followers) {
            if (animation.playState !== 'paused') {
              animation.pause()
            }
            if (animation.currentTime !== lead.currentTime) {
              animation.currentTime = lead.currentTime
            }
          }
        }
      } else if (placed) {
        cancelFollowers()
        resetLayers()
      } else if (!staged && progress === (lead.playbackRate < 0 ? 1 : 0)) {
        // Style the inert layers on the source frame before the live layers change width.
        stageSnapshots()
      }
    }
    frame = requestAnimationFrame(sync)
  }
  frame = requestAnimationFrame(sync)
  let disposed = false
  const edits = new MutationObserver(onEdit)
  for (const { content } of items) {
    edits.observe(content, { subtree: true, characterData: true, childList: true })
  }
  function dispose() {
    if (disposed) {
      return
    }
    disposed = true
    edits.disconnect()
    for (const layer of layers) {
      layer?.remove()
    }
    cancelFollowers()
    resetLayers()
    column.removeAttribute('data-chat-reflow')
    cancelAnimationFrame(frame)
    column.style.removeProperty('translate')
  }
  return dispose
}
