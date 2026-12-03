import type { ComponentProps, ContextType, ReactNode } from 'react'
import { NativeChatSlackMirrorContext } from './slack-mirror/native-chat-slack-mirror'
import { NativeChatAntigravityAuthProvider } from './antigravity-auth/native-chat-antigravity-auth'
import { NativeChatSurface } from './NativeChatSurface'

export function NativeChatStructuredSurface({
  auth,
  mirror,
  surface,
  working,
  children
}: {
  auth: ComponentProps<typeof NativeChatAntigravityAuthProvider>['target']
  mirror: ContextType<typeof NativeChatSlackMirrorContext>
  surface: ComponentProps<typeof NativeChatSurface>['surface']
  working: boolean
  children: ReactNode
}): React.JSX.Element {
  return (
    <NativeChatAntigravityAuthProvider target={auth}>
      <NativeChatSlackMirrorContext.Provider value={mirror}>
        <NativeChatSurface
          surface={surface}
          working={working}
          className="relative [container-type:size]"
        >
          {children}
        </NativeChatSurface>
      </NativeChatSlackMirrorContext.Provider>
    </NativeChatAntigravityAuthProvider>
  )
}
