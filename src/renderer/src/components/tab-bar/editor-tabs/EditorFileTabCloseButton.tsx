import { X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'

export function EditorFileTabCloseButton({
  fileIsDirty,
  showsSelectionChrome: _showsSelectionChrome,
  onClose
}: {
  fileIsDirty: boolean
  showsSelectionChrome: boolean
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <button
      className={
        fileIsDirty
          ? 'hidden group-hover:flex group-focus-within:flex h-[18px] w-[18px] items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground'
          : 'tab-close-reveal-btn flex h-[18px] items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground focus-visible:bg-foreground/10 focus-visible:text-foreground'
      }
      type="button"
      // Share the real close affordance with simulator tabs so E2E exercises their actual button.
      data-tab-close-button="true"
      aria-label={t('auto.components.tab.bar.EditorFileTabCloseButton.4655cf570e', 'Close tab')}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        onClose()
      }}
    >
      <X className="w-3 h-3" />
    </button>
  )
}

/** The dirty dot and close button share one slot so autosave cannot change tab width. */
export function EditorFileTabStatusSlot({
  isDirty,
  isPinned,
  showsSelectionChrome,
  onClose
}: {
  isDirty: boolean
  isPinned: boolean
  showsSelectionChrome: boolean
  onClose: () => void
}): React.JSX.Element {
  return (
    <div
      data-tab-close-slot={isPinned ? undefined : isDirty ? 'dirty' : ''}
      className={
        isDirty
          ? 'relative flex h-[18px] w-[18px] items-center justify-center shrink-0'
          : 'relative flex h-[18px] items-center justify-center shrink-0'
      }
    >
      {isDirty && (
        // Gives way to the close button on hover/focus; pinned tabs have none, so their dot stays.
        <span
          className={`absolute size-1.5 rounded-full bg-foreground/60${
            isPinned ? '' : ' group-hover:hidden group-focus-within:hidden'
          }`}
        />
      )}
      {!isPinned && (
        <EditorFileTabCloseButton
          fileIsDirty={isDirty}
          showsSelectionChrome={showsSelectionChrome}
          onClose={onClose}
        />
      )}
    </div>
  )
}
