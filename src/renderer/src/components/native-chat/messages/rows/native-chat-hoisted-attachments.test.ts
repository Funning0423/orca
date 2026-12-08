import { describe, expect, it } from 'vitest'
import { stripHoistedAttachmentTokens } from './NativeChatUserMessageBody'

const SESSION_UUID = '11111111-2222-3333-4444-555555555555'

describe('stripHoistedAttachmentTokens', () => {
  it('strips committed attachment references while preserving surrounding prose', () => {
    const input = `@/tmp/agent-session-attachments/${SESSION_UUID}/WindowServer-2026-12-07.ips\n\n排查并修复这个问题`
    expect(stripHoistedAttachmentTokens(input)).toBe('排查并修复这个问题')
  })

  it('returns empty string when the message only contains hoisted attachment tokens', () => {
    const input = `@/tmp/agent-session-attachments/${SESSION_UUID}/crash-1.ips\n@/tmp/agent-session-attachments/${SESSION_UUID}/crash-2.ips`
    expect(stripHoistedAttachmentTokens(input)).toBe('')
  })

  it('keeps normal @mentions and non-attachment file paths untouched', () => {
    const input = '请 @alice 核对 @src/renderer/src/assets/main.css 的改动'
    expect(stripHoistedAttachmentTokens(input)).toBe(input)
  })
})
