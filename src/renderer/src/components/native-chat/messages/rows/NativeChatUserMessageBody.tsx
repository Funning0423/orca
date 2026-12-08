// The words of something the person said in the chat: their prompts, and their comments on items.
import { useMemo } from 'react'
import type { RuntimeFileOperationArgs } from '@/runtime/files/runtime-file-client-types'
import { nativeChatTextAttachmentParts } from '../../../../../../shared/native-chat/attachments/native-chat-text-attachment-references'
import { NativeChatMarkdown } from '../../markdown/NativeChatMarkdown'
import { NativeChatCodeBlock } from '../../markdown/code/NativeChatCodeBlock'
import { NativeChatTextAttachments } from '../../media/text/NativeChatTextAttachments'
import { NativeChatUserMessageFold } from './NativeChatUserMessageFold'

export function stripHoistedAttachmentTokens(content: string): string {
  const parts = nativeChatTextAttachmentParts(content, true)
  if (!parts.some((part) => part.path)) {
    return content
  }
  return parts
    .filter((part) => !part.path)
    .map((part) => part.text)
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function NativeChatUserMessageBody({
  messageId,
  markdown,
  drawnMarkdown,
  structuredAttachments = false,
  renderAttachments = true,
  runtimeContext,
  onRefolded
}: {
  messageId: string
  markdown: string
  /** A Slack message's drawn form; copy and folding keep `markdown`. */
  drawnMarkdown?: string
  structuredAttachments?: boolean
  renderAttachments?: boolean
  runtimeContext?: RuntimeFileOperationArgs | null
  onRefolded?: () => void
}): React.JSX.Element | null {
  const rawContent = drawnMarkdown ?? markdown
  const displayContent = useMemo(
    () =>
      structuredAttachments && !renderAttachments
        ? stripHoistedAttachmentTokens(rawContent)
        : rawContent,
    [rawContent, renderAttachments, structuredAttachments]
  )
  if (!displayContent) {
    return null
  }
  return (
    <NativeChatUserMessageFold
      messageId={messageId}
      markdown={displayContent}
      onRefolded={onRefolded}
      // List numbers hang into the bubble's padding; clipping at the text edge cut them off.
      className="-mx-3.5 px-3.5"
    >
      <NativeChatTextAttachments
        content={displayContent}
        structured={structuredAttachments && renderAttachments}
        runtimeContext={runtimeContext}
        renderText={(text) => (
          <NativeChatMarkdown
            rowKey={messageId}
            data-native-chat-find-entry={messageId}
            content={text}
            variant="document"
            slackMentions={drawnMarkdown !== undefined}
            className="text-sm"
            renderCodeBlock={NativeChatCodeBlock}
          />
        )}
      />
    </NativeChatUserMessageFold>
  )
}
