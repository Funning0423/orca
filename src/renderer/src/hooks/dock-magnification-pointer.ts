import {
  isPointerWithinDockEnvelope,
  type DockMagnificationAxis
} from './dock-magnification-geometry'

export type DockPointerHandlers = {
  container: HTMLElement
  axis: DockMagnificationAxis
  axisOnly: boolean
  amplitude: number
  liftPx: number
  reduced: MediaQueryList
  onActivePos: (pos: number, enteredFresh: boolean) => void
  onLeaveEnvelope: () => void
  hasActivePointer: () => boolean
}

export type DockPointerTracker = {
  stopWindowTracking: () => void
  dispose: () => void
}

/**
 * Tracks pointer movement across a dock container and its protruded magnified top envelope
 * so moving through gaps between lifted buttons never triggers a false pointerleave drop.
 */
export function attachDockPointerTracker({
  container,
  axis,
  axisOnly,
  amplitude,
  liftPx,
  reduced,
  onActivePos,
  onLeaveEnvelope,
  hasActivePointer
}: DockPointerHandlers): DockPointerTracker {
  let trackingWindow = false

  const isInEnvelope = (clientX: number, clientY: number): boolean => {
    const rect = container.getBoundingClientRect()
    const maxCrossSize = axis === 'x' ? rect.height : rect.width
    return isPointerWithinDockEnvelope(clientX, clientY, rect, {
      axis,
      axisOnly,
      maxCrossSize,
      amplitude,
      liftPx
    })
  }

  const stopWindowTracking = (): void => {
    if (!trackingWindow) {
      return
    }
    trackingWindow = false
    window.removeEventListener('pointermove', onWindowPointerMove)
  }

  const onWindowPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch' || reduced.matches || event.buttons !== 0) {
      return
    }
    if (isInEnvelope(event.clientX, event.clientY)) {
      onActivePos(axis === 'x' ? event.clientX : event.clientY, false)
      return
    }
    stopWindowTracking()
    onLeaveEnvelope()
  }

  const startWindowTracking = (): void => {
    if (trackingWindow) {
      return
    }
    trackingWindow = true
    window.addEventListener('pointermove', onWindowPointerMove, { passive: true })
  }

  const onPointerEnter = (event: PointerEvent): void => {
    if (event.pointerType === 'touch' || reduced.matches || event.buttons !== 0) {
      return
    }
    stopWindowTracking()
    onActivePos(axis === 'x' ? event.clientX : event.clientY, !hasActivePointer())
  }

  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch' || reduced.matches || event.buttons !== 0) {
      return
    }
    stopWindowTracking()
    onActivePos(axis === 'x' ? event.clientX : event.clientY, false)
  }

  const onPointerLeave = (event: PointerEvent): void => {
    if (!hasActivePointer()) {
      return
    }
    if (!reduced.matches && event.buttons === 0 && isInEnvelope(event.clientX, event.clientY)) {
      onActivePos(axis === 'x' ? event.clientX : event.clientY, false)
      startWindowTracking()
      return
    }
    stopWindowTracking()
    onLeaveEnvelope()
  }

  container.addEventListener('pointermove', onPointerMove, { passive: true })
  container.addEventListener('pointerenter', onPointerEnter, { passive: true })
  container.addEventListener('pointerleave', onPointerLeave, { passive: true })

  return {
    stopWindowTracking,
    dispose: () => {
      stopWindowTracking()
      container.removeEventListener('pointermove', onPointerMove)
      container.removeEventListener('pointerenter', onPointerEnter)
      container.removeEventListener('pointerleave', onPointerLeave)
    }
  }
}
