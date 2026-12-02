import { useLayoutEffect, useRef } from 'react'
import {
  subscribeChatTabPage,
  TAB_SELECTION_MOTION,
  waitsForChatTabPage
} from '../../tab-group/tab-selection-motion'

const SCROLLER = '[data-tab-strip-scroller]'

export function TabSelectionCapsule({ activeId }: { activeId: string | null }): React.JSX.Element {
  const ref = useRef<HTMLSpanElement>(null)
  const last = useRef<{ id: string; left: number; width: number } | null>(null)
  const capsuleMotion = useRef<Animation | null>(null)

  useLayoutEffect(() => {
    const capsule = ref.current
    const strip = capsule?.parentElement
    const groupId = strip?.closest<HTMLElement>('[data-tab-group-strip-id]')?.dataset
      .tabGroupStripId
    if (
      !capsule ||
      !strip ||
      !groupId ||
      strip.closest('[data-split-group]') ||
      typeof ResizeObserver === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const findSlot = () =>
      activeId
        ? strip.querySelector<HTMLElement>(`[data-tab-strip-slot="${CSS.escape(activeId)}"]`)
        : null
    let slot = findSlot()
    let scroller = slot?.closest<HTMLElement>(SCROLLER)
    let observedSlot = slot
    let canSlide = true
    const update = (): void => {
      const old = last.current
      if (!reduced.matches && old && activeId && waitsForChatTabPage(groupId, old.id, activeId)) {
        return
      }
      const bounds = strip.getBoundingClientRect()
      const target = slot?.getBoundingClientRect()
      const clip = scroller?.getBoundingClientRect() ?? bounds
      const left = target ? Math.max(target.left, clip.left) - bounds.left + 2 : 0
      const right = target ? Math.min(target.right, clip.right) - bounds.left - 2 : 0
      const width = right - left
      if (!activeId || width <= 0 || !bounds.height) {
        capsuleMotion.current?.cancel()
        delete strip.dataset.tabCapsuleReady
        last.current = null
        return
      }
      const switched = old !== null && old.id !== activeId
      const running = capsuleMotion.current
      const elapsed = running?.currentTime
      const remaining =
        running?.playState === 'running' && typeof elapsed === 'number'
          ? Math.max(0, Number(running.effect?.getTiming().duration) - elapsed)
          : 0
      if (
        reduced.matches ||
        !old ||
        Math.abs(old.left - left) >= 0.25 ||
        Math.abs(old.width - width) >= 0.25
      ) {
        const from =
          canSlide && old && !reduced.matches && (switched || remaining > 0)
            ? remaining > 0
              ? capsule.getBoundingClientRect()
              : { left: bounds.left + old.left, width: old.width }
            : null
        running?.cancel()
        capsule.style.width = `${width}px`
        capsule.style.transform = `translateX(${left}px)`
        if (from) {
          capsuleMotion.current = capsule.animate(
            [
              {
                transform: `translateX(${from.left - bounds.left}px) scaleX(${from.width / width})`
              },
              { transform: `translateX(${left}px) scaleX(1)` }
            ],
            {
              ...TAB_SELECTION_MOTION,
              duration: switched ? TAB_SELECTION_MOTION.duration : remaining
            }
          )
        }
      }
      last.current = { id: activeId, left, width }
      if (!strip.hasAttribute('data-tab-capsule-ready')) {
        strip.dataset.tabCapsuleReady = ''
      }
    }
    const settle = (): void => {
      canSlide = false
      update()
      canSlide = true
    }
    update()
    const stopWatchingPage = subscribeChatTabPage(groupId, update)
    const observer = new ResizeObserver(update)
    observer.observe(strip)
    if (slot) {
      observer.observe(slot)
    }
    if (scroller) {
      observer.observe(scroller)
    }
    scroller?.addEventListener('scroll', update, { passive: true })
    const observeSlot = new MutationObserver(() => {
      if (observedSlot?.isConnected) {
        return
      }
      slot = findSlot()
      if (slot === observedSlot) {
        return
      }
      if (observedSlot) {
        observer.unobserve(observedSlot)
      }
      observedSlot = slot
      const nextScroller = slot?.closest<HTMLElement>(SCROLLER)
      if (scroller !== nextScroller) {
        if (scroller) {
          observer.unobserve(scroller)
          scroller.removeEventListener('scroll', update)
        }
        scroller = nextScroller
        if (scroller) {
          observer.observe(scroller)
          scroller.addEventListener('scroll', update, { passive: true })
        }
      }
      if (slot) {
        observer.observe(slot)
      }
      update()
    })
    observeSlot.observe(strip, { subtree: true, childList: true })
    reduced.addEventListener('change', settle)
    return () => {
      observeSlot.disconnect()
      stopWatchingPage()
      observer.disconnect()
      scroller?.removeEventListener('scroll', update)
      reduced.removeEventListener('change', settle)
    }
  }, [activeId])

  return <span ref={ref} aria-hidden data-tab-selection-capsule="" />
}
