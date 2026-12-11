export function captureReadingPosition(
  scroller: HTMLElement,
  row: HTMLElement | undefined,
  guide: number
): () => void {
  if (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= 1) {
    return () => {
      scroller.scrollTop = scroller.scrollHeight
    }
  }
  const anchor =
    row &&
    (Array.from(row.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6,p,li,pre')).find(
      (el) => el.getBoundingClientRect().bottom > guide
    ) ??
      row)
  const top = anchor?.getBoundingClientRect().top ?? 0
  return () => {
    if (anchor?.isConnected) {
      const delta = anchor.getBoundingClientRect().top - top
      if (Math.abs(delta) >= 0.5 / (window.devicePixelRatio || 1)) {
        scroller.scrollTop += delta
      }
    }
  }
}
