import { describe, expect, it } from 'vitest'
import { nativeChatAppearanceStyle } from './native-chat-appearance-style'
import { sanitizeBotSidebarStatusPreview } from '../../bots/bot-row-activity-line'

describe('nativeChatAppearanceStyle typography & user preference invariants', () => {
  it('defaults to 16px prose, 27px line-height (1.6875x), 14px code, and 44rem comfortable measure', () => {
    const style = nativeChatAppearanceStyle({ theme: 'light' })
    expect(style['--chat-font-size']).toBe('16px')
    expect(style['--chat-line-height']).toBe('27px')
    expect(style['--chat-code-font-size']).toBe('14px')
    expect(style['--chat-ui-font-size']).toBe('14px')
    expect(style['--chat-content-max-width']).toBe('44rem')
    expect(style['--chat-foreground-mix']).toBe('92%')
  })

  it('preserves explicit user font-size, code-size, width, and terminal-match preferences', () => {
    const custom = nativeChatAppearanceStyle({
      theme: 'dark',
      nativeChatAppearance: { fontSize: 19, codeFontSize: 16, width: 'wide' }
    })
    expect(custom['--chat-font-size']).toBe('19px')
    expect(custom['--chat-line-height']).toBe('32px')
    expect(custom['--chat-code-font-size']).toBe('16px')
    expect(custom['--chat-content-max-width']).toBe('60rem')

    const compact = nativeChatAppearanceStyle({
      theme: 'light',
      nativeChatAppearance: { fontSize: 13 }
    })
    expect(compact['--chat-font-size']).toBe('13px')
    expect(compact['--chat-line-height']).toBe('22px')

    const terminalMatched = nativeChatAppearanceStyle({
      theme: 'dark',
      terminalFontSize: 15,
      nativeChatAppearance: { matchTerminalInterface: true }
    })
    expect(terminalMatched['--chat-font-size']).toBe('15px')
    expect(terminalMatched['--chat-code-font-size']).toBe('15px')
  })
})

describe('sanitizeBotSidebarStatusPreview', () => {
  it('hides raw shell command previews while keeping needs-you and human summaries intact', () => {
    expect(sanitizeBotSidebarStatusPreview('shell: "${ORCA_BIN}" --status', false)).toBeNull()
    expect(sanitizeBotSidebarStatusPreview('bash: pnpm check:changed', false)).toBeNull()
    expect(sanitizeBotSidebarStatusPreview('shell: approve destructive rm?', true)).toBe(
      'shell: approve destructive rm?'
    )
    expect(sanitizeBotSidebarStatusPreview('已完成中文排版和侧栏清理核验', false)).toBe(
      '已完成中文排版和侧栏清理核验'
    )
  })
})
