// The person's own message bubble, for their prompts and anything else they said in the chat.
import { cn } from '@/lib/class-names'

export function NativeChatUserBubble({
  className,
  children
}: {
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div
      data-native-chat-user-bubble=""
      className={cn(
        'native-chat-user-bubble min-w-0 max-w-[82%] rounded-[22px] border border-transparent bg-chat-user-surface px-4.5 py-2.5 text-sm text-chat-foreground-strong',
        className
      )}
    >
      {children}
    </div>
  )
}
