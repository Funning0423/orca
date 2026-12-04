import type { DockMagnificationAxis, ItemMotionState } from './dock-magnification-geometry'

export function clearDockStyles(item: HTMLElement, axisOnly: boolean): void {
  if (axisOnly) {
    item.style.removeProperty('translate')
    item.style.removeProperty('scale')
    return
  }
  item.style.removeProperty('--dock-scale')
  item.style.removeProperty('--dock-x')
  item.style.removeProperty('--dock-y')
  item.style.removeProperty('--dock-lift')
  item.style.removeProperty('--dock-z')
}

export function clearMountedDockStyles(
  container: HTMLElement,
  selector: string,
  states: WeakMap<HTMLElement, ItemMotionState>,
  axisOnly: boolean
): void {
  for (const item of container.querySelectorAll<HTMLElement>(selector)) {
    states.delete(item)
    clearDockStyles(item, axisOnly)
  }
}

export function applyDockStyles(
  item: HTMLElement,
  { scale, shift }: ItemMotionState,
  {
    axis,
    axisOnly,
    amplitude,
    liftPx
  }: {
    axis: DockMagnificationAxis
    axisOnly: boolean
    amplitude: number
    liftPx: number
  }
): void {
  const shiftPx = `${shift.toFixed(2)}px`
  const scaleText = scale.toFixed(4)
  if (axisOnly) {
    item.style.translate = axis === 'x' ? shiftPx : `0 ${shiftPx}`
    item.style.scale = axis === 'x' ? `${scaleText} 1` : `1 ${scaleText}`
    return
  }
  const normalized = amplitude > 0 ? Math.max(0, (scale - 1) / amplitude) : 0
  item.style.setProperty('--dock-scale', scaleText)
  if (axis === 'x') {
    item.style.setProperty('--dock-x', shiftPx)
    item.style.setProperty('--dock-y', '0px')
    item.style.setProperty('--dock-lift', `${(-liftPx * normalized).toFixed(2)}px`)
  } else {
    item.style.setProperty('--dock-x', `${(liftPx * 0.65 * normalized).toFixed(2)}px`)
    item.style.setProperty('--dock-y', shiftPx)
    item.style.setProperty('--dock-lift', '0px')
  }
  item.style.setProperty('--dock-z', String(Math.round(normalized * 20)))
}
