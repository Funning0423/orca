import type { ReadingAnchor } from './sidebar-chat-reading-position'

function occupiedBounds(element: Element) {
  const contents = new Range()
  contents.selectNodeContents(element)
  const children = element.querySelectorAll('*')
  return () => {
    const box = element.getBoundingClientRect()
    const text = contents.getBoundingClientRect()
    let top = box.top
    let bottom = box.bottom
    for (const child of children) {
      const rect = child.getBoundingClientRect()
      if (rect.width || rect.height) {
        top = Math.min(top, rect.top)
        bottom = Math.max(bottom, rect.bottom)
      }
    }
    if (text.width || text.height) {
      top = Math.min(top, text.top)
      bottom = Math.max(bottom, text.bottom)
    }
    return { box, top, bottom }
  }
}

function sampleTrack(points: { progress: number; y: number }[], progress: number): number {
  const right = points.findIndex((point) => point.progress >= progress)
  const a = points[Math.max(0, right - 1)]
  const b = points[right] ?? points.at(-1)!
  return a.y + ((b.y - a.y) * (progress - a.progress)) / (b.progress - a.progress || 1)
}

function followingBlocks(block: HTMLElement, rows: boolean, limit: number, guide: number) {
  const elements: HTMLElement[] = []
  for (let el = block.nextElementSibling; el instanceof HTMLElement; el = el.nextElementSibling) {
    if (rows && !el.hasAttribute('data-native-chat-row-key')) {
      continue
    }
    if (el.getBoundingClientRect().top > limit || getComputedStyle(el).translate !== 'none') {
      break
    }
    elements.push(el)
  }
  if (!elements.length) {
    return undefined
  }
  const initialBoundary = rows && block.childElementCount === 1 ? block.firstElementChild! : block
  const next = rows ? null : elements.at(-1)?.nextElementSibling
  // Dense rows keep their natural layout instead of measuring every descendant on every paint.
  const footprint = [initialBoundary, ...elements, ...(next ? [next] : [])]
  if (
    footprint.reduce((count, element) => count + 1 + element.getElementsByTagName('*').length, 0) >
    192
  ) {
    return undefined
  }
  const parent = block.parentElement
  const surface =
    !rows &&
    elements.length > 1 &&
    parent &&
    elements.at(-1) === parent.lastElementChild &&
    !parent.style.blockSize
      ? parent
      : undefined
  const tailInset = surface
    ? surface.getBoundingClientRect().bottom -
      surface.lastElementChild!.getBoundingClientRect().bottom
    : 0
  const tracks = elements.map((element) => {
    const tail = !!surface && element === surface.lastElementChild
    const top = element.getBoundingClientRect()[tail ? 'bottom' : 'top']
    return {
      element,
      tail,
      bounds: occupiedBounds(element),
      original: element.style.translate,
      points: [{ progress: 0, y: top - guide }],
      painted: top,
      offset: 0
    }
  })
  const leading = occupiedBounds(initialBoundary)
  const nextBounds = next && occupiedBounds(next)
  return {
    measureAt(progress: number, line: number) {
      for (const { element, tail, points } of tracks) {
        const point = {
          progress,
          y: element.getBoundingClientRect()[tail ? 'bottom' : 'top'] - line
        }
        // The upper hull leaves a clear path past intermediate line breaks in either direction.
        while (points.length >= 2) {
          const a = points.at(-2)!
          const b = points.at(-1)!
          if ((b.y - a.y) * (progress - b.progress) > (point.y - b.y) * (b.progress - a.progress)) {
            break
          }
          points.pop()
        }
        points.push(point)
      }
    },
    advance(guide: number, progress: number, step: number, settled: boolean): boolean {
      let previousBottom = leading().bottom
      const geometry = tracks.map(({ tail, bounds, offset }) => {
        const { box, top: first, bottom: last } = bounds()
        const gap = Math.max(0, first - offset - previousBottom)
        previousBottom = last - offset
        return {
          natural: (tail ? box.bottom : box.top) - offset,
          bottom: previousBottom,
          gap,
          room: 0
        }
      })
      // The final block stays inside its Markdown surface; adjacent ink retains its reading order.
      let room = surface
        ? Infinity
        : rows
          ? 0
          : Math.max(
              0,
              (nextBounds?.().top ?? parent?.getBoundingClientRect().bottom ?? previousBottom) -
                previousBottom
            )
      for (let i = geometry.length - 1; i >= 0; i--) {
        geometry[i].room = room
        room += geometry[i].gap
      }
      let previousOffset = 0
      let pending = false
      for (const [i, track] of tracks.entries()) {
        const { natural, gap, room } = geometry[i]
        const target = settled ? natural : guide + sampleTrack(track.points, progress)
        const delta = Math.max(-step, Math.min(step, target - track.painted))
        const wanted = track.painted + delta - natural
        previousOffset = Math.max(
          previousOffset - gap,
          Math.min(room, Math.abs(wanted) < 0.25 ? 0 : wanted)
        )
        track.painted = natural + previousOffset
        if (previousOffset !== track.offset) {
          track.offset = previousOffset
          track.element.style.translate = previousOffset ? `0 ${previousOffset}px` : track.original
        }
        pending ||= previousOffset !== 0
      }
      // Keep the bubble and its footer around the actual translated final line.
      if (surface && geometry.length) {
        const last = geometry.at(-1)!
        const height =
          last.bottom + previousOffset + tailInset - surface.getBoundingClientRect().top
        surface.style.blockSize = previousOffset ? `${height}px` : ''
      }
      return pending
    },
    clear() {
      surface?.style.removeProperty('block-size')
      for (const { element, original } of tracks) {
        element.style.translate = original
      }
    }
  }
}

export function trackFollowingChatBlocks(
  anchor: ReadingAnchor | undefined,
  scroller: HTMLElement,
  column: HTMLElement
) {
  if (
    !anchor?.block.matches('.native-chat-markdown > p') ||
    !anchor.block.closest('.native-chat-assistant-bubble')
  ) {
    return undefined
  }
  const { block, range } = anchor
  // Only retime plain in-flow prose. Keep positioned, replaced and decorated layouts together.
  const surface = block.parentElement
  if (
    !surface ||
    Array.from(surface.querySelectorAll('*')).some((element) => {
      const style = getComputedStyle(element)
      return (
        (!element.firstElementChild && !element.textContent?.trim()) ||
        !['block', 'inline', 'list-item'].includes(style.display) ||
        style.position !== 'static' ||
        style.float !== 'none' ||
        style.transform !== 'none' ||
        style.translate !== 'none' ||
        style.verticalAlign !== 'baseline' ||
        style.boxShadow !== 'none' ||
        style.textShadow !== 'none' ||
        style.filter !== 'none'
      )
    })
  ) {
    return undefined
  }
  const limit = scroller.getBoundingClientRect().bottom + 120
  const start = column.getBoundingClientRect().width
  const line = range.getBoundingClientRect().top
  const groups = [followingBlocks(block, false, limit, line)]
  const row = block.closest<HTMLElement>('[data-native-chat-row-key]')
  if (row) {
    groups.push(followingBlocks(row, true, limit, line))
  }
  let end = start
  let previousTime = performance.now()
  return {
    measureAt(progress: number) {
      if (progress === 1) {
        end = column.getBoundingClientRect().width
      }
      const line = range.getBoundingClientRect().top
      groups.forEach((group) => group?.measureAt(progress, line))
    },
    advance(settled = false): boolean {
      const now = performance.now()
      const step = Math.min(now - previousTime, 42) * 0.65
      previousTime = now
      const width = column.getBoundingClientRect().width
      const progress = Math.max(0, Math.min(1, (width - start) / (end - start || 1)))
      const line = range.getBoundingClientRect().top
      let pending = false
      for (const group of groups) {
        if (group?.advance(line, progress, step, settled)) {
          pending = true
        }
      }
      return pending
    },
    clear: () => groups.forEach((group) => group?.clear())
  }
}
