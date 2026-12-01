import { createActiveWindowFixture } from './native-chat-active-window-factory.test-fixture'

export const botHome = createActiveWindowFixture('botHome', {
  draft: '请继续核对侧栏长名称留白与中文长段阅读节奏。'
})
export const workerChat = createActiveWindowFixture('worker')
export const projectChat = createActiveWindowFixture('project')
export const narrowWindow = createActiveWindowFixture('botHome', {
  width: 820,
  draft: '窄窗下核对中文排版与按钮热区。'
})
export const customUserFontSize = createActiveWindowFixture('botHome', {
  fontSize: 19,
  codeFontSize: 16,
  draft: '用户自定义 19px 字号偏好保持生效。'
})
export const reducedTransparency = createActiveWindowFixture('botHome', { reduceEffects: true })
export const workspacePopoverOpen = createActiveWindowFixture('project', {
  clickSelector: '[data-composer-workspace-trigger]'
})
export const turnOutlineOpen = createActiveWindowFixture('botHome', {
  clickSelector: '[data-native-chat-outline-trigger]'
})
export const sessionActivityOpen = createActiveWindowFixture('botHome', {
  clickSelector: '[data-native-chat-session-activity-trigger]'
})
export const sidebarNavOpen = createActiveWindowFixture('botHome', {
  keyOpenSelector: '[data-sidebar-app-nav-trigger]'
})
export const statusMenuOpen = createActiveWindowFixture('botHome', {
  keyOpenSelector: '[data-sidebar-status-trigger]'
})
