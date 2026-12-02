import { X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

export function SortableTabCloseButton({
  tabTitle,
  isActive: _isActive,
  onClose
}: {
  tabTitle: string
  isActive: boolean
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <button
      className={cn(
        'tab-close-reveal-btn relative z-10 flex h-[18px] items-center justify-center rounded-full shrink-0 text-muted-foreground hover:bg-foreground/10 hover:text-foreground focus-visible:bg-foreground/10 focus-visible:text-foreground'
      )}
      // Why: stable accessible name lets E2E drive the real close path instead of calling the store.
      aria-label={t('auto.components.tab.bar.SortableTab.6df69d9388', 'Close tab {{value0}}', {
        value0: tabTitle
      })}
      type="button"
      data-tab-close-button="true"
      onPointerDown={(e) => {
        if (e.button === 0) {
          e.stopPropagation()
        }
      }}
      onMouseDown={(e) => {
        if (e.button === 0) {
          e.stopPropagation()
        }
      }}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }}
    >
      <X className="w-3 h-3" />
    </button>
  )
}
