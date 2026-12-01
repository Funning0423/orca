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
      className={cn(
        'native-chat-user-bubble min-w-0 max-w-[80%] rounded-[18px] border border-transparent bg-chat-user-surface px-4 py-2.5 text-sm leading-relaxed text-chat-foreground-strong',
        className
      )}
    >
      {children}
    </div>
  )
}
