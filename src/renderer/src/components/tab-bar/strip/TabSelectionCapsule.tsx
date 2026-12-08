import { useLayoutEffect, useRef } from 'react'
import {
  subscribeChatTabPage,
  TAB_SELECTION_MOTION,
  waitsForChatTabPage
} from '../../tab-group/tab-selection-motion'

const SCROLLER = '[data-tab-strip-scroller]'
const MAX_DOCK_CAPSULE_SCALE = 1.3
const CAPSULE_SIDE_INSET = 1

export function TabSelectionCapsule({ activeId }: { activeId: string | null }): React.JSX.Element {
  const ref = useRef<HTMLSpanElement>(null)
  const startRef = useRef<HTMLSpanElement>(null)
  const centerRef = useRef<HTMLSpanElement>(null)
  const endRef = useRef<HTMLSpanElement>(null)
  const last = useRef<{ id: string; left: number; width: number } | null>(null)
  const capsuleMotion = useRef<Animation[]>([])

  useLayoutEffect(() => {
    const capsule = ref.current
    const startCap = startRef.current
    const center = centerRef.current
    const end = endRef.current
    const mask = capsule?.parentElement
    const strip = mask?.parentElement
    const groupId = strip?.closest<HTMLElement>('[data-tab-group-strip-id]')?.dataset
      .tabGroupStripId
    if (
      !capsule ||
      !startCap ||
      !center ||
      !end ||
      !mask ||
      !strip ||
      !groupId ||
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
    const cancelMotion = (): void => {
      for (const animation of capsuleMotion.current) {
        animation.cancel()
      }
      capsuleMotion.current = []
    }
    const update = (): void => {
      const old = last.current
      if (!reduced.matches && old && activeId && waitsForChatTabPage(groupId, old.id, activeId)) {
        return
      }
      const bounds = strip.getBoundingClientRect()
      const target = slot?.getBoundingClientRect()
      const clip = scroller?.getBoundingClientRect() ?? bounds
      const dockScale = Number(slot?.style.getPropertyValue('--dock-scale')) || 1
      const restPaintWidth = target ? target.width / dockScale - CAPSULE_SIDE_INSET * 2 : 0
      const scaleInset =
        target && dockScale > MAX_DOCK_CAPSULE_SCALE
          ? (target.width - restPaintWidth * MAX_DOCK_CAPSULE_SCALE) / 2
          : CAPSULE_SIDE_INSET
      const left = target
        ? Math.max(target.left + scaleInset, clip.left + CAPSULE_SIDE_INSET) - bounds.left
        : 0
      const right = target
        ? Math.min(target.right - scaleInset, clip.right - CAPSULE_SIDE_INSET) - bounds.left
        : 0
      const width = right - left
      if (!activeId || width <= 0 || !bounds.height) {
        cancelMotion()
        delete strip.dataset.tabCapsuleReady
        last.current = null
        return
      }
      const switched = old !== null && old.id !== activeId
      const [running] = capsuleMotion.current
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
              ? capsule.getBoundingClientRect().left - bounds.left
              : old.left
            : null
        const fromWidth =
          from !== null && remaining > 0 ? capsule.getBoundingClientRect().width : old?.width
        cancelMotion()
        if (!strip.hasAttribute('data-tab-capsule-ready')) {
          strip.dataset.tabCapsuleReady = ''
        }
        const radius = capsule.offsetHeight / 2
        const offset = (x: number): string => `translateX(${x}px)`
        const middle = (size: number, cap: number): string =>
          `${offset(cap)} scaleX(${Math.max(0, size - 2 * cap)})`
        const capScale = (cap: number): string => `scaleX(${cap / radius})`
        const endCap = (size: number, cap: number): string =>
          `${offset(size - cap)} ${capScale(cap)}`
        const capWidth = Math.min(radius, width / 2)
        capsule.style.width = `${width}px`
        capsule.style.setProperty('--tab-capsule-radius', `${radius}px`)
        capsule.style.transform = offset(left)
        startCap.style.transform = capScale(capWidth)
        center.style.transform = middle(width, capWidth)
        end.style.transform = endCap(width, capWidth)
        if (from !== null && fromWidth !== undefined) {
          const timing = {
            ...TAB_SELECTION_MOTION,
            duration: switched ? TAB_SELECTION_MOTION.duration : remaining
          }
          capsuleMotion.current = [
            capsule.animate(
              [
                { transform: offset(from), width: `${fromWidth}px` },
                { transform: offset(left), width: `${width}px` }
              ],
              timing
            )
          ]
        }
      }
      last.current = { id: activeId, left, width }
    }
    const settle = (): void => {
      canSlide = false
      update()
      canSlide = true
    }
    let transitionFrame = 0
    let activeWidthTransitions = 0
    let transitionDeadline = 0
    const stopTransitionSync = (): void => {
      activeWidthTransitions = 0
      if (transitionFrame) {
        cancelAnimationFrame(transitionFrame)
        transitionFrame = 0
      }
    }
    const tickTransitionSync = (now: number): void => {
      update()
      if (activeWidthTransitions > 0 && now < transitionDeadline) {
        transitionFrame = requestAnimationFrame(tickTransitionSync)
      } else {
        stopTransitionSync()
      }
    }
    const isTabWidthTransition = (event: TransitionEvent): boolean =>
      event.propertyName === 'width' ||
      event.propertyName === 'min-width' ||
      event.propertyName === 'max-width'
    const onTransitionRun = (event: TransitionEvent): void => {
      if (reduced.matches || !isTabWidthTransition(event)) {
        return
      }
      activeWidthTransitions += 1
      transitionDeadline = performance.now() + 420
      if (!transitionFrame) {
        transitionFrame = requestAnimationFrame(tickTransitionSync)
      }
    }
    const onTransitionFinish = (event: TransitionEvent): void => {
      if (!isTabWidthTransition(event)) {
        return
      }
      activeWidthTransitions = Math.max(0, activeWidthTransitions - 1)
      update()
      if (activeWidthTransitions === 0) {
        stopTransitionSync()
      }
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
    strip.addEventListener('transitionrun', onTransitionRun)
    strip.addEventListener('transitionend', onTransitionFinish)
    strip.addEventListener('transitioncancel', onTransitionFinish)
    const hoverObserver = new MutationObserver(update)
    if (slot) {
      hoverObserver.observe(slot, { attributeFilter: ['style'] })
    }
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
      hoverObserver.disconnect()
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
        hoverObserver.observe(slot, { attributeFilter: ['style'] })
      }
      update()
    })
    observeSlot.observe(strip, { subtree: true, childList: true })
    reduced.addEventListener('change', settle)
    return () => {
      stopTransitionSync()
      strip.removeEventListener('transitionrun', onTransitionRun)
      strip.removeEventListener('transitionend', onTransitionFinish)
      strip.removeEventListener('transitioncancel', onTransitionFinish)
      observeSlot.disconnect()
      hoverObserver.disconnect()
      stopWatchingPage()
      observer.disconnect()
      scroller?.removeEventListener('scroll', update)
      reduced.removeEventListener('change', settle)
    }
  }, [activeId])

  return (
    <span aria-hidden data-tab-capsule-mask="">
      <span ref={ref} data-tab-selection-capsule="">
        <span ref={startRef} data-tab-capsule-part="start" />
        <span ref={centerRef} data-tab-capsule-part="center" />
        <span ref={endRef} data-tab-capsule-part="end" />
      </span>
    </span>
  )
}
