import type { ReadingAnchor } from './sidebar-chat-reading-position'

function textEdges(element: HTMLElement) {
  if (
    !element.matches('p, ol, ul, h1, h2, h3, h4, h5, h6') ||
    element.querySelector('img, video, svg, button, input, pre, table, iframe, canvas')
  ) {
    return undefined
  }
  const walk = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  let first: Text | undefined
  let last: Text | undefined
  for (let node = walk.nextNode(); node instanceof Text; node = walk.nextNode()) {
    if (node.data.trim()) {
      first ??= node
      last = node
    }
  }
  if (!first || !last) {
    return undefined
  }
  const start = new Range()
  const end = new Range()
  const head = first.data.length - first.data.trimStart().length
  const tail = last.data.trimEnd().length
  start.setStart(first, head)
  start.setEnd(first, head + 1)
  end.setStart(last, tail - 1)
  end.setEnd(last, tail)
  return { start, end }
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
  const parent = block.parentElement
  const surface =
    !rows &&
    elements.length > 1 &&
    parent &&
    elements.at(-1) === parent.lastElementChild &&
    !parent.querySelector('img, video, pre, table, iframe, canvas') &&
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
      edges: rows ? undefined : textEdges(element),
      original: element.style.translate,
      points: [{ progress: 0, y: top - guide }],
      painted: top,
      offset: 0
    }
  })
  const leading = rows ? undefined : textEdges(block)
  const initialBoundary = rows && block.childElementCount === 1 ? block.firstElementChild! : block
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
      const leadingEnd = leading?.end.getClientRects()[0]?.bottom
      let previousBottom = leadingEnd ?? initialBoundary.getBoundingClientRect().bottom
      const geometry = tracks.map(({ element, tail, edges, offset }) => {
        const box = element.getBoundingClientRect()
        const first = edges?.start.getClientRects()[0]?.top ?? box.top
        const last = edges?.end.getClientRects()[0]?.bottom ?? box.bottom
        const gap = Math.max(0, first - offset - previousBottom)
        previousBottom = last - offset
        return { natural: (tail ? box.bottom : box.top) - offset, gap, room: 0 }
      })
      // The final block stays inside its Markdown surface; adjacent ink retains its reading order.
      let room = surface
        ? Infinity
        : rows
          ? 0
          : Math.max(
              0,
              (block.parentElement?.getBoundingClientRect().bottom ?? previousBottom) -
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
        const offset = Math.max(
          previousOffset - gap,
          Math.min(room, track.painted + delta - natural)
        )
        previousOffset = Math.abs(offset) < 0.25 ? 0 : offset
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
          last.natural + previousOffset + tailInset - surface.getBoundingClientRect().top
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
  const limit = scroller.getBoundingClientRect().bottom + 120
  const start = column.getBoundingClientRect().width
  const line = range.getBoundingClientRect().top
  const groups = [followingBlocks(block, false, limit, line)]
  const row = block.closest<HTMLElement>('[data-native-chat-row-key]')
  if (row) {
    groups.push(followingBlocks(row, true, limit, line))
  }
  let cancelled = false
  const clear = () => {
    cancelled = true
    changes.disconnect()
    groups.forEach((group) => group.clear())
  }
  const changes = new MutationObserver(clear)
  let observing = false
  let end = start
  let previousTime = performance.now()
  return {
    measureAt(progress: number) {
      if (progress === 1) {
        end = column.getBoundingClientRect().width
      }
      const line = range.getBoundingClientRect().top
      groups.forEach((group) => group.measureAt(progress, line))
    },
    advance(settled = false): boolean {
      if (cancelled) {
        return false
      }
      if (!observing && block.parentElement) {
        changes.observe(block.parentElement, {
          childList: true,
          subtree: true,
          characterData: true
        })
        if (row?.parentElement) {
          changes.observe(row.parentElement, { childList: true })
        }
        observing = true
      }
      const now = performance.now()
      const step = Math.min(now - previousTime, 42) * 0.65
      previousTime = now
      const width = column.getBoundingClientRect().width
      const progress = Math.max(0, Math.min(1, (width - start) / (end - start || 1)))
      const line = range.getBoundingClientRect().top
      let pending = false
      for (const group of groups) {
        if (group.advance(line, progress, step, settled)) {
          pending = true
        }
      }
      return pending
    },
    clear
  }
}
