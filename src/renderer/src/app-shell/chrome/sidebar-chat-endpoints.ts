import type { ChatColumnMeasurement } from './sidebar-chat-flight-source'
import {
  bubbleSelector,
  measureChatEndpoints,
  px,
  type Block,
  type ChatEndpointMotion
} from './sidebar-chat-endpoint-geometry'

function translation(x: number, y: number): string {
  return `${px(x)} ${px(y)} 0px`
}

function clip(width: number, height: number): string {
  return `inset(0 ${px(width)} ${px(height)} 0)`
}

function fadeFrames(incoming: boolean, heightDelta: number): Keyframe[] {
  return Array.from({ length: 21 }, (_, index) => {
    const t = index / 20
    const offset = 0.3 + 0.4 * t
    const mix = t * t * (3 - 2 * t)
    return { offset, opacity: (incoming ? mix : 1 - mix) ** 0.45 }
  })
    .concat([
      { offset: 0, opacity: incoming ? 0 : 1 },
      { offset: 1, opacity: incoming ? 1 : 0 }
    ])
    .sort((a, b) => a.offset - b.offset)
    .map((frame) => ({
      ...frame,
      '--chat-endpoint-ink-clip': px(
        Math.max(0, heightDelta * (incoming ? 1 - frame.offset : frame.offset))
      )
    }))
}

function cloneChatElement(element: HTMLElement, deep: boolean): HTMLElement {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: cloneNode preserves the original element's DOM class.
  return element.cloneNode(deep) as HTMLElement
}

function makeReplica(block: Block): HTMLElement {
  const { element, origin, start, end } = block
  const replica = cloneChatElement(element, true)
  replica.removeAttribute('id')
  replica.querySelectorAll('[id]').forEach((child) => child.removeAttribute('id'))
  replica
    .querySelectorAll('[data-native-chat-find-entry]')
    .forEach((child) => child.removeAttribute('data-native-chat-find-entry'))
  replica.removeAttribute('data-native-chat-find-entry')
  replica.setAttribute('data-chat-endpoint-copy', '')
  replica.style.width = px(start.width)
  if (
    element instanceof HTMLLIElement &&
    replica instanceof HTMLLIElement &&
    element.parentElement instanceof HTMLOListElement
  ) {
    const list = element.parentElement
    const step = list.reversed ? -1 : 1
    let value = list.hasAttribute('start') ? list.start : list.reversed ? list.children.length : 1
    for (const item of list.children) {
      if (item instanceof HTMLLIElement && item.hasAttribute('value')) {
        value = item.value
      }
      if (item === element) {
        break
      }
      value += step
    }
    replica.value = value
  }

  let layer = replica
  // Keep the markdown and list selectors that set line height, code pills and indentation.
  for (
    let parent = element.parentElement;
    parent && parent !== origin;
    parent = parent.parentElement
  ) {
    const wrapper = cloneChatElement(parent, false)
    wrapper.removeAttribute('id')
    wrapper.removeAttribute('data-native-chat-find-entry')
    wrapper.setAttribute('data-chat-endpoint-copy-wrapper', '')
    wrapper.append(layer)
    layer = wrapper
  }
  layer.inert = true
  layer.setAttribute('aria-hidden', 'true')
  layer.setAttribute('data-chat-endpoint-layer', '')
  layer.style.width = px(start.width)
  layer.style.left = px(end.x)
  layer.style.top = px(end.y)
  return layer
}

export type ChatEndpointFlight = { cleanup: () => void; reverse: () => void }

export function prepareChatEndpoints(
  measurements: readonly ChatColumnMeasurement[],
  motion: ChatEndpointMotion
): Map<HTMLElement, ChatEndpointFlight> {
  const result = new Map<HTMLElement, ChatEndpointFlight>()
  const geometry = measureChatEndpoints(measurements, motion)
  if (!geometry) {
    return result
  }
  const { columns, ends, shellInsets, contentWidths } = geometry
  for (const { column, rows } of columns) {
    const animations: Animation[] = []
    const layers: HTMLElement[] = []
    const shells: HTMLElement[] = []
    const rollingRows: HTMLElement[] = []
    const paintFrames: HTMLElement[] = []
    const incomingBlocks: HTMLElement[] = []
    const animate = (element: HTMLElement, frames: Keyframe[]): void => {
      animations.push(
        element.animate(frames, { duration: motion.duration, easing: motion.easing, fill: 'both' })
      )
    }
    for (const row of rows) {
      const end = ends.get(row.element)
      if (!end?.width || Math.abs(row.width - end.width) < 0.1) {
        row.element.removeAttribute('data-chat-endpoint-row')
        row.element.style.removeProperty('--chat-endpoint-row-width')
        continue
      }
      row.element.setAttribute('data-chat-endpoint-row', '')
      row.element.style.setProperty('--chat-endpoint-row-width', px(end.width))
      rollingRows.push(row.element)
      animate(row.element, [{ height: px(row.height) }, { height: px(end.height) }])
      for (const block of row.blocks) {
        const { element, start, end } = block
        const x = start.x - end.x
        const y = start.y - end.y
        if (x || y) {
          animate(element, [{ translate: translation(x, y) }, { translate: translation(0, 0) }])
        }
        if (element.matches(bubbleSelector)) {
          const surface = cloneChatElement(element, false)
          for (const attribute of surface.getAttributeNames()) {
            if (attribute !== 'class') {
              surface.removeAttribute(attribute)
            }
          }
          surface.setAttribute('data-chat-endpoint-shell', '')
          const [left, top] = shellInsets.get(element) ?? [0, 0]
          surface.style.left = px(-left)
          surface.style.top = px(-top)
          element.setAttribute('data-chat-endpoint-shell-owner', '')
          element.prepend(surface)
          shells.push(element)
          layers.push(surface)
          animate(surface, [
            { width: px(start.width), height: px(start.height) },
            { width: px(end.width), height: px(end.height) }
          ])
        } else if (element.hasAttribute('data-chat-bubble-content')) {
          const width = Math.max(start.width, end.width)
          if (width > end.width) {
            element.style.setProperty('--chat-endpoint-paint-width', px(width))
            element.setAttribute('data-chat-endpoint-paint-frame', '')
            paintFrames.push(element)
            for (const [child, childWidth] of contentWidths.get(element) ?? []) {
              if (childWidth) {
                child.style.setProperty('--chat-endpoint-paint-width', px(childWidth))
                child.setAttribute('data-chat-endpoint-paint-frame', '')
                paintFrames.push(child)
              }
            }
          }
          animate(element, [
            { clipPath: clip(width - start.width, end.height - start.height) },
            { clipPath: clip(width - end.width, 0) }
          ])
        } else if (Math.abs(end.height - start.height) > 2) {
          const layer = makeReplica(block)
          block.origin.append(layer)
          layers.push(layer)
          element.setAttribute('data-chat-endpoint-incoming', '')
          incomingBlocks.push(element)
          animate(layer, [{ translate: translation(x, y) }, { translate: translation(0, 0) }])
          animate(layer, fadeFrames(false, start.height - end.height))
          animate(element, fadeFrames(true, end.height - start.height))
        }
      }
    }
    if (rollingRows.length) {
      result.set(column, {
        cleanup: () => {
          for (const layer of layers) {
            layer.remove()
          }
          for (const animation of animations) {
            animation.cancel()
          }
          for (const block of incomingBlocks) {
            block.removeAttribute('data-chat-endpoint-incoming')
          }
          for (const shell of shells) {
            shell.removeAttribute('data-chat-endpoint-shell-owner')
          }
          for (const row of rollingRows) {
            row.removeAttribute('data-chat-endpoint-row')
            row.style.removeProperty('--chat-endpoint-row-width')
          }
          for (const frame of paintFrames) {
            frame.removeAttribute('data-chat-endpoint-paint-frame')
            frame.style.removeProperty('--chat-endpoint-paint-width')
          }
        },
        // oxlint-disable-next-line unicorn/no-array-reverse -- Animation.reverse() reverses playback.
        reverse: () => animations.forEach((animation) => animation.reverse())
      })
    }
  }
  return result
}
