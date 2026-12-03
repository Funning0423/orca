import type { ComponentProps } from 'react'
import { useAppStore } from '@/store'
import { NativeChatComposerWorkspace } from './NativeChatComposerWorkspace'
import { NativeChatComposerAuthFooter } from './NativeChatComposerWorkspacePopover'

export function NativeChatComposerDetails(
  props: ComponentProps<typeof NativeChatComposerWorkspace>
): React.JSX.Element {
  const shown = useAppStore((state) => state.settings?.nativeChatComposerDetails === true)
  return shown ? <NativeChatComposerWorkspace {...props} /> : <NativeChatComposerAuthFooter />
}
