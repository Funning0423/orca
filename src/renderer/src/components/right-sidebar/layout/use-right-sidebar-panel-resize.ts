import { useSidebarResize } from '@/hooks/useSidebarResize'
import { useSidebarWidthFlight } from '@/app-shell/chrome/use-sidebar-width-flight'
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
  const handleBeforeOpenChange = useSidebarWidthFlight(
    'right',
    stacked ? undefined : renderedRightSidebarWidth + activityBarSideWidth
  )
  const { containerRef, isResizing, onResizeStart } = useSidebarResize<HTMLDivElement>({
    isOpen,
    width: renderedRightSidebarWidth,
    minWidth: RIGHT_SIDEBAR_MIN_WIDTH,
    maxWidth: computeMaxRightSidebarPanelWidth(windowWidth, activityBarSideWidth),
    deltaSign: -1,
    renderedExtraWidth: activityBarSideWidth,
    applyRenderedSize: stacked ? clearInlinePanelWidth : undefined,
    beforeOpenChangeWidthApply: handleBeforeOpenChange,
    setWidth
  })

  return {
    renderedRightSidebarWidth,
    containerRef,
    isResizing,
    onResizeStart
  }
}
