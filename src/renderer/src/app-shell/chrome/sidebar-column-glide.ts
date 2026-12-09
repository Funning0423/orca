import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'

import type { SidebarMorphTrack } from './sidebar-morph-dom'

export function measureTranscriptGlideTracks(
  expandedW: number,
  currentShellW: number
): SidebarMorphTrack[] {
  const tracks: SidebarMorphTrack[] = []
  for (const col of document.querySelectorAll<HTMLElement>(
    '[data-native-chat-transcript-column]'
  )) {
    if (col.hasAttribute('data-transcript-sidebar-translation') || !col.parentElement) {
      continue
    }
    const lockedW = col.getBoundingClientRect().width
    if (lockedW <= 0) {
      continue
    }
    const rawMaxW = getComputedStyle(col).maxWidth
    const maxW = rawMaxW.endsWith('px') ? Number.parseFloat(rawMaxW) : Number.POSITIVE_INFINITY
    const pStyle = getComputedStyle(col.parentElement)
    const padL = Number.parseFloat(pStyle.paddingLeft) || 0
    const padR = Number.parseFloat(pStyle.paddingRight) || 0
    const parentInnerW = Math.max(0, col.parentElement.getBoundingClientRect().width - padL - padR)

    const availAtClosed = Math.max(0, parentInnerW + (currentShellW - APP_RAIL_WIDTH))
    const availAtOpen = Math.max(0, parentInnerW + (currentShellW - expandedW))
    const shiftAtClosed =
      Math.max(0, (availAtClosed - Math.min(maxW, availAtClosed)) / 2) -
      Math.max(0, (availAtClosed - lockedW) / 2)
    const shiftAtOpen =
      Math.max(0, (availAtOpen - Math.min(maxW, availAtOpen)) / 2) -
      Math.max(0, (availAtOpen - lockedW) / 2)

    if (Math.abs(shiftAtClosed) >= 0.5 || Math.abs(shiftAtOpen) >= 0.5) {
      tracks.push({
        element: col,
        closed: { transform: `translate3d(${shiftAtClosed}px, 0, 0)` },
        open: { transform: `translate3d(${shiftAtOpen}px, 0, 0)` }
      })
    }
  }
  return tracks
}
