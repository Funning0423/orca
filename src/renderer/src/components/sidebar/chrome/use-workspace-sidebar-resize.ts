import { useSidebarResize } from '@/hooks/useSidebarResize'
import { useSidebarWidthFlight } from '@/app-shell/chrome/use-sidebar-width-flight'
import { APP_RAIL_WIDTH } from '@/components/app-rail/app-rail-layout'
import { setSidebarLiveWidth } from './sidebar-live-width'

const MIN_WIDTH = 220
const MAX_WIDTH = 500

export function useWorkspaceSidebarResize(
  isOpen: boolean,
  width: number,
  overlayRailMode: boolean,
  setWidth: (width: number) => void
) {
  const beforeOpenChangeWidthApply = useSidebarWidthFlight('left', width)
  return useSidebarResize<HTMLDivElement>({
    isOpen,
    width,
    minWidth: MIN_WIDTH,
    maxWidth: MAX_WIDTH,
    deltaSign: 1,
    collapsedWidth: overlayRailMode ? APP_RAIL_WIDTH : 0,
    setWidth,
    onDraftWidthChange: setSidebarLiveWidth,
    beforeOpenChangeWidthApply
  })
}
