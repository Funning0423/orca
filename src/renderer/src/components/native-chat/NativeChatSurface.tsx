import { useMemo, useState, type ReactNode } from 'react'
import { cn } from '@/lib/class-names'
import { LinkActionPopover } from '@/components/link-actions/LinkActionPopover'
import { NATIVE_CHAT_APPEARANCE_ROOT_CLASS } from './appearance/native-chat-appearance-style'
import { NativeChatHeaderSlotContext } from './pane/actions/native-chat-header-slot-context'
import { NativeChatFindBar } from './viewport/find/NativeChatFindBar'
import { NativeChatFindQueryContext } from './viewport/find/native-chat-find-query'
import { NativeChatSessionHistoryScopeContext } from './native-chat-session-history-scope'
import { NativeChatLinkProviders } from './links/actions/NativeChatLinkProviders'
import {
  NativeChatHostFindContext,
  type NativeChatHostFind
} from './viewport/find/native-chat-host-find'
import type { NativeChatSurfaceState } from './use-native-chat-surface'

/** Every chat screen's root: the surface's handlers, appearance, context menu, link popover, and
 *  the link handler its rows read, and the Session History its composer's `/resume` opens. */
export function NativeChatSurface({
  surface,
  working,
  children,
  className,
  ...dataAttributes
}: {
  surface: NativeChatSurfaceState
  working: boolean
  children: ReactNode
  /** Extra root classes, e.g. the size container a structured chat's worker dock measures. */
  className?: string
} & Record<`data-${string}`, string | undefined>): React.JSX.Element {
  const {
    rootRef,
    rootProps,
    appearance,
    onLinkClick,
    openFile,
    sessionHistory,
    find,
    menu,
    linkActionRequest,
    closeLinkActions
  } = surface
  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null)
  const headerSlotValue = useMemo(
    () => ({ slot: headerSlot, setSlot: setHeaderSlot }),
    [headerSlot]
  )
  return (
    <div
      ref={rootRef}
      data-native-chat-root="true"
      data-native-chat-working={working ? 'true' : 'false'}
      tabIndex={-1}
      {...dataAttributes}
      {...rootProps}
      className={cn(
        NATIVE_CHAT_APPEARANCE_ROOT_CLASS,
        'flex h-full min-h-0 w-full flex-col focus:outline-none',
        className
      )}
      style={appearance}
      data-native-chat-scheme={appearance.colorScheme}
    >
      <NativeChatHeaderSlotContext value={headerSlotValue}>
        <NativeChatLinkProviders links={{ onLinkClick, openFile }}>
          <NativeChatSessionHistoryScopeContext.Provider value={sessionHistory}>
            <NativeChatFindQueryContext value={find.isOpen ? find.query : ''}>
              {children}
            </NativeChatFindQueryContext>
          </NativeChatSessionHistoryScopeContext.Provider>
        </NativeChatLinkProviders>
      </NativeChatHeaderSlotContext>

      {menu}
      <LinkActionPopover request={linkActionRequest} onClose={closeLinkActions} />
    </div>
  )
}

/** The surface's Find bar, placed by each screen over its transcript. */
export function NativeChatSurfaceFindBar({
  surface,
  isVisible,
  hostFind
}: {
  surface: NativeChatSurfaceState
  isVisible: boolean
  hostFind?: NativeChatHostFind | null
}): React.JSX.Element | null {
  if (!surface.find.isOpen) {
    return null
  }
  const bar = <NativeChatFindBar find={surface.find} isVisible={isVisible} />
  return hostFind === undefined ? (
    bar
  ) : (
    <NativeChatHostFindContext value={hostFind}>{bar}</NativeChatHostFindContext>
  )
}
