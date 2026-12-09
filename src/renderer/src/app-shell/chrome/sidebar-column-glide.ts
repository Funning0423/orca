import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'

type GlidingColumn = {
  col: HTMLElement
  shiftAtClosed: number
  shiftAtOpen: number
}

export type LeftColumnGlideHandle = {
  apply: (h: number) => void
  clear: () => void
}

/** Pre-compute horizontal X glide so locked transcript columns arrive at their final unlocked left edge by p=0.45. */
export function createLeftColumnHorizontalGlide(
  expandedW: number,
  currentShellW: number
): LeftColumnGlideHandle {
  const entries: GlidingColumn[] = []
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
      entries.push({ col, shiftAtClosed, shiftAtOpen })
    }
  }

  return {
    apply(h: number) {
      const clampedH = Math.max(0, Math.min(1, h))
      for (const { col, shiftAtClosed, shiftAtOpen } of entries) {
        if (!col.isConnected || !col.hasAttribute('data-orca-anim-width-locked')) {
          continue
        }
        const tx = shiftAtClosed * (1 - clampedH) + shiftAtOpen * clampedH
        if (Math.abs(tx) >= 0.05) {
          col.setAttribute('data-orca-anim-glide-x', 'true')
          col.style.transform = `translate3d(${tx.toFixed(2)}px, 0, 0)`
        } else {
          col.removeAttribute('data-orca-anim-glide-x')
          col.style.removeProperty('transform')
        }
      }
    },
    clear() {
      for (const { col } of entries) {
        col.removeAttribute('data-orca-anim-glide-x')
        col.style.removeProperty('transform')
      }
      entries.length = 0
    }
  }
}
