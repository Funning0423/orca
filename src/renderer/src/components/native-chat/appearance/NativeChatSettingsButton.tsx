import { MoreHorizontal } from 'lucide-react'
import { useAppStore } from '../../../store/index'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '../../ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '../../ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../ui/tooltip'
import { getChatWidthOptions } from '../../settings/appearance/chat/chat-appearance-search'
import { writeNativeChatAppearance } from './native-chat-appearance-write'

export function NativeChatSettingsButton({
  actions,
  splitTourTarget = false
}: {
  actions?: React.ReactNode
  splitTourTarget?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const width = useAppStore((state) => state.settings?.nativeChatAppearance?.width ?? 'comfortable')
  const label = t('components.native-chat.settings', 'Chat settings')

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-sm"
              aria-label={label}
              data-contextual-tour-target={splitTourTarget ? 'chat-pane-split-target' : undefined}
              onClick={(event) => event.stopPropagation()}
            >
              <MoreHorizontal className="size-[18px]" strokeWidth={1.8} />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={4}>
          {label}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
        {actions}
        {actions ? <DropdownMenuSeparator /> : null}
        <DropdownMenuLabel>{t('settings.appearance.chat.width', 'Width')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={width}>
          {getChatWidthOptions(t).map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              onSelect={() => {
                void writeNativeChatAppearance((current) => ({ ...current, width: option.value }))
              }}
            >
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
