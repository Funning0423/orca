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
        'native-chat-user-bubble min-w-0 max-w-[82%] rounded-[20px] border border-chat-user-border bg-chat-user-surface px-4.5 py-2.5 text-sm text-chat-foreground-strong shadow-[0_1px_2px_rgb(0_0_0/0.03)] dark:shadow-[0_1px_3px_rgb(0_0_0/0.24)]',
        className
      )}
    >
      {children}
    </div>
  )
}
