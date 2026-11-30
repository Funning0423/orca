import type { ComponentProps, ContextType, ReactNode } from 'react'
import { NativeChatCrewContext } from '../orchestration-crew/use-native-chat-crew'
import { NativeChatSlackMirrorContext } from './slack-mirror/native-chat-slack-mirror'
import { NativeChatAntigravityAuthProvider } from './antigravity-auth/native-chat-antigravity-auth'
import { NativeChatSurface } from './NativeChatSurface'

/** The native structured surface keeps its providers around the transcript and dock. */
export function NativeChatStructuredSurface({
  auth,
  mirror,
  crew,
  surface,
  working,
  children
}: {
  auth: ComponentProps<typeof NativeChatAntigravityAuthProvider>['target']
  mirror: ContextType<typeof NativeChatSlackMirrorContext>
  crew: ContextType<typeof NativeChatCrewContext>
  surface: ComponentProps<typeof NativeChatSurface>['surface']
  working: boolean
  children: ReactNode
}) {
  return (
    <NativeChatAntigravityAuthProvider target={auth}>
      <NativeChatSlackMirrorContext.Provider value={mirror}>
        <NativeChatCrewContext.Provider value={crew}>
          <NativeChatSurface
            surface={surface}
            working={working}
            className="relative [container-type:size]"
          >
            {children}
          </NativeChatSurface>
        </NativeChatCrewContext.Provider>
      </NativeChatSlackMirrorContext.Provider>
    </NativeChatAntigravityAuthProvider>
  )
}
