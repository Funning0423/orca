import { useLayoutEffect, type RefObject } from 'react'
import {
  isSidebarAnimationInFlight,
  onSidebarAnimationSettled
} from '@/app-shell/chrome/sidebar-animation-flight'
import { APP_RAIL_WIDTH } from '../../../app-rail/app-rail-layout'

export function useTranscriptSidebarTranslation(
  columnRef: RefObject<HTMLDivElement | null>,
  isVisible: boolean
): void {
  useLayoutEffect(() => {
    const column = columnRef.current
    const parent = column?.parentElement
    const workspace = column?.closest('[data-workspace-chrome]')
    const frameElement = workspace?.parentElement
    const appearance = column?.closest('[data-native-chat-root]')
    const sidebar = workspace?.previousElementSibling?.querySelector<HTMLElement>(
      '[data-sidebar-expanded-width]'
    )
    if (
      !isVisible ||
      !column ||
      !parent?.classList.contains('native-chat-transcript-inset') ||
      !sidebar ||
      !frameElement ||
      !appearance ||
      column.closest('[data-split-group]') ||
      typeof ResizeObserver === 'undefined' ||
      typeof MutationObserver === 'undefined'
    ) {
      return
    }

    let openInset: number | undefined
    let closedInset: number | undefined
    let frame: number | undefined
    let readyTimer: number | undefined
    const reset = (): void => {
      if (frame !== undefined) {
        window.cancelAnimationFrame(frame)
      }
      if (readyTimer !== undefined) {
        window.cancelAnimationFrame(readyTimer)
      }
      frame = readyTimer = undefined
      openInset = closedInset = undefined
      delete column.dataset.transcriptSidebarTranslation
      column.style.removeProperty('--transcript-open-inset')
      column.style.removeProperty('--transcript-closed-inset')
    }
    let deferredDuringFlight = false
    const measure = (): void => {
      if (isSidebarAnimationInFlight() || column.hasAttribute('data-orca-anim-width-locked')) {
        deferredDuringFlight = true
        return
      }
      deferredDuringFlight = false
      const expandedWidth = Number(sidebar.dataset.sidebarExpandedWidth)
      const { maxWidth } = getComputedStyle(column)
      const max = maxWidth.endsWith('px') ? Number.parseFloat(maxWidth) : Number.NaN
      if (
        !Number.isFinite(max) ||
        !Number.isFinite(expandedWidth) ||
        expandedWidth <= APP_RAIL_WIDTH ||
        sidebar.dataset.sidebarResizing
      ) {
        if (openInset !== undefined) {
          reset()
        }
        return
      }

      const { paddingLeft, paddingRight } = getComputedStyle(parent)
      const available =
        parent.getBoundingClientRect().width -
        Number.parseFloat(paddingLeft) -
        Number.parseFloat(paddingRight)
      const total = available + sidebar.getBoundingClientRect().width
      // Use the narrower endpoint to keep every line at its actual responsive width throughout.
      if (total - expandedWidth < max) {
        if (openInset !== undefined) {
          reset()
        }
        return
      }

      const nextOpen = (total - expandedWidth - max) / 2
      const nextClosed = (total - APP_RAIL_WIDTH - max) / 2
      if (
        openInset !== undefined &&
        closedInset !== undefined &&
        Math.abs(nextOpen - openInset) < 0.25 &&
        Math.abs(nextClosed - closedInset) < 0.25
      ) {
        return
      }
      openInset = nextOpen
      closedInset = nextClosed
      column.style.setProperty('--transcript-open-inset', `${nextOpen}px`)
      column.style.setProperty('--transcript-closed-inset', `${nextClosed}px`)
      if (frame !== undefined) {
        window.cancelAnimationFrame(frame)
      }
      if (readyTimer !== undefined) {
        window.cancelAnimationFrame(readyTimer)
      }
      column.dataset.transcriptSidebarTranslation = 'initial'
      frame = window.requestAnimationFrame(() => {
        readyTimer = window.requestAnimationFrame(() => {
          column.dataset.transcriptSidebarTranslation = 'ready'
        })
      })
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(frameElement)
    const settings = new MutationObserver(measure)
    settings.observe(appearance, { attributes: true, attributeFilter: ['style'] })
    settings.observe(parent, { attributes: true, attributeFilter: ['class'] })
    settings.observe(sidebar, {
      attributes: true,
      attributeFilter: ['data-sidebar-expanded-width', 'data-sidebar-resizing']
    })
    const unsubscribeSettled = onSidebarAnimationSettled(() => {
      if (deferredDuringFlight && column.isConnected) {
        measure()
      }
    })
    return () => {
      unsubscribeSettled()
      resize.disconnect()
      settings.disconnect()
      reset()
    }
  }, [columnRef, isVisible])
}
