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
  return <div ref={containerRef} data-right-sidebar-container="" />
}

function WorkspaceHost({
  mountSidebar,
  open
}: {
  mountSidebar: boolean
  open: boolean
}): React.JSX.Element {
  return (
    <>
      <div data-workspace-shell-content="" />
      {mountSidebar ? <RightSidebarHarness open={open} /> : null}
    </>
  )
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.runOnlyPendingTimers()
  vi.useRealTimers()
})

it('clears data-right-sidebar-flight on the workspace shell when unmounted mid-flight and on settle', () => {
  const { container, rerender } = render(<WorkspaceHost mountSidebar open />)
  const shell = container.querySelector('[data-workspace-shell-content]')
  const panel = container.querySelector('[data-right-sidebar-container]')
  expect(shell).not.toBeNull()
  expect(panel).not.toBeNull()
  expect(shell?.hasAttribute('data-right-sidebar-flight')).toBe(false)

  rerender(<WorkspaceHost mountSidebar open={false} />)
  expect(shell?.getAttribute('data-right-sidebar-flight')).toBe('true')
  expect(panel?.getAttribute('data-right-sidebar-flight')).toBe('true')
  expect(isSidebarAnimationInFlight()).toBe(true)

  // Unmount mid-flight before the 280ms settle timer runs; React clears containerRef.current first.
  rerender(<WorkspaceHost mountSidebar={false} open={false} />)
  expect(shell?.hasAttribute('data-right-sidebar-flight')).toBe(false)
  expect(panel?.hasAttribute('data-right-sidebar-flight')).toBe(false)
  expect(isSidebarAnimationInFlight()).toBe(false)

  // Remounting and completing a normal open->close cycle also clears the attribute at settle.
  rerender(<WorkspaceHost mountSidebar open={false} />)
  const remountedPanel = container.querySelector('[data-right-sidebar-container]')
  expect(shell?.hasAttribute('data-right-sidebar-flight')).toBe(false)

  rerender(<WorkspaceHost mountSidebar open />)
  expect(shell?.getAttribute('data-right-sidebar-flight')).toBe('true')
  expect(remountedPanel?.getAttribute('data-right-sidebar-flight')).toBe('true')
  expect(isSidebarAnimationInFlight()).toBe(true)

  act(() => {
    vi.runAllTimers()
  })
  expect(shell?.hasAttribute('data-right-sidebar-flight')).toBe(false)
  expect(remountedPanel?.hasAttribute('data-right-sidebar-flight')).toBe(false)
  expect(isSidebarAnimationInFlight()).toBe(false)
})
