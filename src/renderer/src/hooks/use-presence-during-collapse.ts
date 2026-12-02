import { useEffect, useRef, useState } from 'react'

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** Keeps collapsible panel content mounted during the close spring, then unmounts cleanly. */
export function usePresenceDuringCollapse(open: boolean, durationMs = 280): boolean {
  const [closing, setClosing] = useState(false)
  const wasOpenRef = useRef(open)

  useEffect(() => {
    const wasOpen = wasOpenRef.current
    wasOpenRef.current = open

    if (open) {
      setClosing(false)
      return
    }

    if (!wasOpen || durationMs <= 0 || prefersReducedMotion()) {
      setClosing(false)
      return
    }

    setClosing(true)
    const timer = window.setTimeout(() => {
      setClosing(false)
    }, durationMs)
    return () => {
      window.clearTimeout(timer)
    }
  }, [durationMs, open])

  return open || closing
}
