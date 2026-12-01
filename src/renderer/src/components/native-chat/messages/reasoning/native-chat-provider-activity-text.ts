import type { Translate } from '@/i18n/use-translate'
import { NATIVE_CHAT_COMMAND_ACTIVITY } from '../../../../../../shared/native-chat/transcript/turns/native-chat-turn-activity'

/** Only translate Orca's canned status copy; provider-authored progress remains verbatim. */
export function nativeChatProviderActivityText(text: string, t: Translate): string {
  switch (text) {
    case NATIVE_CHAT_COMMAND_ACTIVITY:
      return t('components.native-chat.providerActivity.runningCommand', 'Running a command')
    case 'Drafting a response':
      return t('components.native-chat.providerActivity.drafting', 'Drafting a response')
    case 'Updating the plan':
      return t('components.native-chat.providerActivity.plan', 'Updating the plan')
    case 'Thinking through the request':
      return t('components.native-chat.providerActivity.reasoning', 'Thinking through the request')
    case 'Editing files':
      return t('components.native-chat.providerActivity.editingFiles', 'Editing files')
    case 'Using an external tool':
      return t('components.native-chat.providerActivity.externalTool', 'Using an external tool')
    case 'Reviewing tool results':
      return t('components.native-chat.providerActivity.reviewingResults', 'Reviewing tool results')
    case 'Coordinating with another agent':
      return t(
        'components.native-chat.providerActivity.coordination',
        'Coordinating with another agent'
      )
    case 'Searching the web':
      return t('components.native-chat.providerActivity.webSearch', 'Searching the web')
    case 'Inspecting an image':
      return t('components.native-chat.providerActivity.viewImage', 'Inspecting an image')
    case 'Generating an image':
      return t('components.native-chat.providerActivity.generateImage', 'Generating an image')
    case 'Reviewing changes':
      return t('components.native-chat.providerActivity.reviewChanges', 'Reviewing changes')
    case 'Compacting the conversation':
      return t('components.native-chat.providerActivity.compacting', 'Compacting the conversation')
    case 'Processing workspace guidance':
      return t('components.native-chat.providerActivity.guidance', 'Processing workspace guidance')
    case 'Waiting':
      return t('components.native-chat.providerActivity.waiting', 'Waiting')
  }
  const duration = /^Waiting for (\d+[hms](?: \d+[ms])*)$/.exec(text)?.[1]
  return duration
    ? t('components.native-chat.providerActivity.waitingFor', 'Waiting for {{duration}}', {
        duration
      })
    : text
}
