// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { isSidebarAnimationInFlight } from '@/app-shell/chrome/sidebar-animation-flight'
import { useRightSidebarPanelResize } from './use-right-sidebar-panel-resize'

function RightSidebarHarness({ open }: { open: boolean }): React.JSX.Element {
  const { containerRef } = useRightSidebarPanelResize({
    isOpen: open,
    width: 320,
    activityBarSideWidth: 0,
    stacked: false,
    setWidth: () => {}
  })
  return (
    <div ref={containerRef} data-right-sidebar-container="">
      <div data-right-sidebar-body-card="" />
    </div>
  )
}

function WorkspaceHost({
  mountSidebar,
  open
}: {
  mountSidebar: boolean
  open: boolean
}): React.JSX.Element | null {
  return mountSidebar ? <RightSidebarHarness open={open} /> : null
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.runOnlyPendingTimers()
  vi.useRealTimers()
})

it('releases sidebar motion on interruption and normal settlement', () => {
  const { container, rerender } = render(<WorkspaceHost mountSidebar open />)
  const panel = container.querySelector('[data-right-sidebar-body-card]')
  expect(panel).not.toBeNull()

  rerender(<WorkspaceHost mountSidebar open={false} />)
  expect(panel?.hasAttribute('data-sidebar-moving-backdrop')).toBe(true)
  expect(isSidebarAnimationInFlight()).toBe(true)

  // Unmount mid-flight before the 280ms settle timer runs; React clears containerRef.current first.
  rerender(<WorkspaceHost mountSidebar={false} open={false} />)
  expect(panel?.hasAttribute('data-sidebar-moving-backdrop')).toBe(false)
  expect(isSidebarAnimationInFlight()).toBe(false)

  // Remounting and completing a normal open->close cycle also clears the attribute at settle.
  rerender(<WorkspaceHost mountSidebar open={false} />)
  const remountedPanel = container.querySelector('[data-right-sidebar-body-card]')

  rerender(<WorkspaceHost mountSidebar open />)
  expect(remountedPanel?.hasAttribute('data-sidebar-moving-backdrop')).toBe(true)
  expect(isSidebarAnimationInFlight()).toBe(true)

  act(() => {
    vi.runAllTimers()
  })
  expect(remountedPanel?.hasAttribute('data-sidebar-moving-backdrop')).toBe(false)
  expect(isSidebarAnimationInFlight()).toBe(false)
})
