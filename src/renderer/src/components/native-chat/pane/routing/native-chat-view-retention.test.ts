import { describe, expect, it } from 'vitest'
import { chatViewRetention } from './native-chat-view-retention'

const retained = (ids: readonly string[]): string[] =>
  chatViewRetention.retainedAmong(new Set(ids)).split('\n').filter(Boolean)

describe('chatViewRetention', () => {
  it('keeps at most one hidden chat while showing chats', () => {
    const ids = Array.from({ length: 50 }, (_, index) => `tab-${String(index).padStart(2, '0')}`)
    for (const id of ids) {
      chatViewRetention.show('layer-a', [id])
    }
    expect(retained(ids)).toEqual(['tab-48', 'tab-49'])

    chatViewRetention.show('layer-b', ['other'])
    expect(retained([...ids, 'other'])).toEqual(['other', 'tab-48', 'tab-49'])
    chatViewRetention.show('layer-a', [])
    expect(retained([...ids, 'other'])).toEqual(['other', 'tab-49'])
    chatViewRetention.show('layer-b', [])
    expect(retained([...ids, 'other'])).toEqual([])
  })
})
