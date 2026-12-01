import { memo, useContext, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ListTree } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { NativeChatHeaderSlotContext } from '../../pane/actions/native-chat-header-slot-context'
import { useNativeChatTranscriptInteractive } from '../../conversation/projection/NativeChatContextClearFade'
import type { NativeChatRailItem } from './native-chat-message-rail-items'
import { NativeChatRailMessagePanel } from './NativeChatRailMessagePanel'
import type { NativeChatMessageRailState } from './use-native-chat-message-rail'

/** On-demand turn outline replacing the persistent right-edge tick ladder. */
export const NativeChatTurnOutlineButton = memo(function NativeChatTurnOutlineButton({
  rail,
  onSelect,
  listEnabled = true
}: {
  rail: NativeChatMessageRailState
  onSelect: (item: NativeChatRailItem) => void
  listEnabled?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  useUiLanguageRevision()
  const headerSlot = useContext(NativeChatHeaderSlotContext)
  const interactive = useNativeChatTranscriptInteractive()
  const [open, setOpen] = useState(false)
  const [focusRequest, setFocusRequest] = useState(0)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const panelId = useId()

  const positions = useMemo(
    () => new Map(rail.items.map((item, index) => [item.id, index])),
    [rail.items]
  )

  if (!rail.visible || rail.items.length === 0) {
    return null
  }

  const label = t('components.native-chat.railLabel', 'Your messages')
  const tooltipLabel = `${label} (${rail.items.length})`
  const canOpen = listEnabled && interactive

  const handleOpenChange = (next: boolean): void => {
    if (next && !canOpen) {
      return
    }
    setOpen(next)
    if (next) {
      setFocusRequest((count) => count + 1)
    }
  }

  const pickItem = (id: string): void => {
    const item =
      rail.loadedItems.find((candidate) => candidate.id === id) ??
      rail.items.find((candidate) => candidate.id === id)
    setOpen(false)
    if (item) {
      onSelect(item)
    }
  }

  const control = (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-sm"
              data-native-chat-outline-trigger=""
              aria-label={label}
              aria-keyshortcuts="Alt+ArrowDown"
              disabled={!canOpen}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                if (
                  event.altKey &&
                  event.key === 'ArrowDown' &&
                  !event.ctrlKey &&
                  !event.metaKey &&
                  !event.shiftKey
                ) {
                  event.preventDefault()
                  handleOpenChange(true)
                }
              }}
            >
              <ListTree className="size-[18px]" strokeWidth={1.8} aria-hidden />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={4}>
          {tooltipLabel}
        </TooltipContent>
      </Tooltip>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={6}
        className="w-[300px]"
        onClick={(event) => event.stopPropagation()}
      >
        <NativeChatRailMessagePanel
          panelRef={panelRef}
          panelId={panelId}
          items={rail.items}
          positions={positions}
          activeId={rail.activeId}
          mode="focus"
          focusRequest={focusRequest}
          embedded
          onPick={pickItem}
          onEscape={() => setOpen(false)}
          onPromote={() => {}}
          onFocusLeave={() => {}}
          onPointerEnter={() => {}}
          onPointerLeave={() => {}}
        />
      </PopoverContent>
    </Popover>
  )

  if (headerSlot?.slot) {
    return createPortal(control, headerSlot.slot)
  }

  return <div className="pointer-events-auto absolute top-1 right-9 z-20">{control}</div>
})
