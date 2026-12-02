import { useSidebarResize } from '@/hooks/useSidebarResize'
import { useWindowWidth } from './use-window-width'
import {
  clampRightSidebarPanelWidth,
  computeMaxRightSidebarPanelWidth,
  RIGHT_SIDEBAR_MIN_WIDTH
} from './right-sidebar-width'

function clearInlinePanelWidth(container: HTMLDivElement): void {
  container.style.width = ''
}

export function useRightSidebarPanelResize({
  isOpen,
  width,
  activityBarSideWidth,
  stacked,
  setWidth
}: {
  isOpen: boolean
  width: number
  activityBarSideWidth: number
  stacked: boolean
  setWidth: (width: number) => void
}) {
  const windowWidth = useWindowWidth()
  const renderedRightSidebarWidth = clampRightSidebarPanelWidth(
    width,
    windowWidth,
    activityBarSideWidth
  )
  return {
    renderedRightSidebarWidth,
    ...useSidebarResize<HTMLDivElement>({
      isOpen,
      width: renderedRightSidebarWidth,
      minWidth: RIGHT_SIDEBAR_MIN_WIDTH,
      maxWidth: computeMaxRightSidebarPanelWidth(windowWidth, activityBarSideWidth),
      deltaSign: -1,
      renderedExtraWidth: activityBarSideWidth,
      applyRenderedSize: stacked ? clearInlinePanelWidth : undefined,
      setWidth
    })
  }
}
