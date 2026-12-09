import React from 'react'
import { SortableContext } from '@dnd-kit/sortable'
import { TabStripTooltipProvider } from './TabStripTooltipProvider'

/** A bot's Home in its own slot left of the strip: outside its scroll, so it never moves or scrolls away. */
export function PinnedHomeTabSlot({
  sortableIds,
  singleTab,
  withStrip,
  children
}: {
  sortableIds: string[]
  singleTab: boolean
  /** Other tabs share the bar. */
  withStrip: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    // Its own context: the windowed strip leaves Home out, and Home still takes drops after it.
    <SortableContext items={sortableIds}>
      <div
        data-single-tab={singleTab ? '' : undefined}
        data-pinned-home-slot=""
        // Read by the pane header: with side tabs beside it, Home adds a second 40px floor its action budget must keep.
        data-pinned-home-with-strip={withStrip ? '' : undefined}
        className="group/tab-strip flex min-h-0 w-max min-w-10 shrink overflow-hidden [&>[data-tab-strip-slot]]:min-w-0 [&>[data-tab-strip-slot]]:max-w-full"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <TabStripTooltipProvider>{children}</TabStripTooltipProvider>
      </div>
    </SortableContext>
  )
}
