// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { findVirtualizedDomScrollAnchor } from './virtualized-scroll-anchor-recording'

function makeRect(top: number, height: number): DOMRect {
  return {
    top,
    bottom: top + height,
    height,
    left: 0,
    right: 260,
    width: 260,
    x: 0,
    y: top,
    toJSON: () => ({})
  }
}

describe('findVirtualizedDomScrollAnchor', () => {
  it('skips pinned sticky headers as the primary anchor so clicks never stall restoration', () => {
    const scrollElement = document.createElement('div')
    scrollElement.scrollTop = 180
    scrollElement.getBoundingClientRect = () => makeRect(100, 400)

    const stickyHeader = document.createElement('div')
    stickyHeader.dataset.rowKey = 'header-gemini'
    stickyHeader.setAttribute('data-worktree-sticky-header-active', 'true')
    stickyHeader.getBoundingClientRect = () => makeRect(100, 28)

    const firstRow = document.createElement('div')
    firstRow.dataset.rowKey = 'row-worktree-1'
    firstRow.getBoundingClientRect = () => makeRect(124, 44)

    const secondRow = document.createElement('div')
    secondRow.dataset.rowKey = 'row-worktree-2'
    secondRow.getBoundingClientRect = () => makeRect(168, 44)

    scrollElement.append(stickyHeader, firstRow, secondRow)
    document.body.append(scrollElement)

    try {
      const anchor = findVirtualizedDomScrollAnchor({
        scrollElement,
        itemElementSelector: '[data-row-key]',
        getItemElementKey: (element) => element.getAttribute('data-row-key'),
        rowIndexByKey: new Map([
          ['header-gemini', 0],
          ['row-worktree-1', 1],
          ['row-worktree-2', 2]
        ])
      })

      expect(anchor).toEqual({
        key: 'row-worktree-1',
        fallbackKeys: ['row-worktree-2', 'header-gemini'],
        offset: 0,
        scrollTop: 180
      })
    } finally {
      scrollElement.remove()
    }
  })
})
