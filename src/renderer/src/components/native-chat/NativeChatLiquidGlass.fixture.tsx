import { createActiveWindowFixture } from './native-chat-active-window-factory.test-fixture'

const GLASS_DRAFT = '核对无边框双区层次：左侧通透液态玻璃，右侧保持较高不透明度以便专注阅读。'

export const liquidGlassOn = createActiveWindowFixture('botHome', {
  liquidGlass: 'glass',
  backdrop: true,
  draft: GLASS_DRAFT
})

export const liquidGlassOff = createActiveWindowFixture('botHome', {
  liquidGlass: 'solid',
  backdrop: true,
  draft: GLASS_DRAFT
})

export const liquidGlassReducedEffects = createActiveWindowFixture('botHome', {
  liquidGlass: 'glass',
  reduceEffects: true,
  backdrop: true,
  draft: GLASS_DRAFT
})

export const liquidGlassProjectOn = createActiveWindowFixture('project', {
  liquidGlass: 'glass',
  backdrop: true,
  draft: GLASS_DRAFT
})
