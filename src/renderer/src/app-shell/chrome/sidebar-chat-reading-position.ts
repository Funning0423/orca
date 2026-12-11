export function captureReadingPosition(
  scroller: HTMLElement,
  row: HTMLElement | undefined,
  guide: number,
  column?: HTMLElement
): (smooth?: boolean) => void {
  let correction = 0
  const originalTransform = column?.style.transform ?? ''
  const offset = (value: number): void => {
    if (!column || value === correction) {
      return
    }
    correction = value
    column.style.transform = value
      ? `translateY(${value}px) ${originalTransform}`.trim()
      : originalTransform
  }
  if (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= 1) {
    const gap = column
      ? scroller.getBoundingClientRect().bottom - column.getBoundingClientRect().bottom
      : 0
    return (smooth) => {
      scroller.scrollTop = scroller.scrollHeight
      if (smooth && column && scroller.scrollHeight > scroller.clientHeight + 1) {
        const error =
          scroller.getBoundingClientRect().bottom -
          column.getBoundingClientRect().bottom -
          gap +
          correction
        // scrollTop is snapped to a device pixel even when the layout's height is fractional.
        offset(Math.abs(error) <= 1 ? error : 0)
      } else {
        offset(0)
      }
    }
  }
  const anchor =
    row &&
    (Array.from(row.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6,p,li,pre')).find(
      (el) => el.getBoundingClientRect().bottom > guide
    ) ??
      row)
  const top = anchor?.getBoundingClientRect().top ?? 0
  return (smooth) => {
    if (!smooth) {
      offset(0)
    }
    if (anchor?.isConnected) {
      const delta = anchor.getBoundingClientRect().top - top - correction
      if (Math.abs(delta) >= 0.5 / (window.devicePixelRatio || 1)) {
        scroller.scrollTop += delta
      }
      if (smooth) {
        const error = top - anchor.getBoundingClientRect().top + correction
        offset(Math.abs(error) <= 1 ? error : 0)
      }
    }
  }
}
