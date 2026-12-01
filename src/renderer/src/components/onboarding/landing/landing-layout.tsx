import { ShortcutKeyCombo } from '../../ui/ShortcutKeyCombo'
import type { ShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import promptLightIconUrl from '../../../../../../resources/app-icons/orca-prompt-light-mac.png?url'
import promptDarkIconUrl from '../../../../../../resources/app-icons/orca-prompt-dark-mac.png?url'
import { useTranslate } from '@/i18n/use-translate'

export type LandingShortcutItem = {
  id: string
  shortcut: ShortcutKeyComboDetails
  action: string
}

export const LANDING_ACTION_BUTTON_CLASS =
  'inline-flex items-center gap-1.5 bg-secondary/70 border border-border/80 text-foreground font-medium text-sm px-4 py-2 rounded-md cursor-pointer hover:bg-accent transition-colors'

export function LandingBrand(): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <div className="flex size-20 items-center justify-center">
        <img
          src={promptLightIconUrl}
          alt={t('auto.components.Landing.520304a067', 'Orca logo')}
          className="size-20 object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.14)] dark:hidden"
        />
        <img
          src={promptDarkIconUrl}
          alt={t('auto.components.Landing.520304a067', 'Orca logo')}
          className="hidden size-20 object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.45)] dark:block"
        />
      </div>
      <h1 className="text-4xl font-bold text-foreground tracking-tight">
        {t('auto.components.Landing.6ca6ff404e', 'ORCA')}
      </h1>
    </>
  )
}

export function LandingShortcutList({
  shortcuts
}: {
  shortcuts: readonly LandingShortcutItem[]
}): React.JSX.Element {
  return (
    <div className="mt-6 w-full max-w-xs space-y-2">
      {shortcuts.map((shortcut) => (
        <div key={shortcut.id} className="grid grid-cols-[1fr_auto] items-center gap-3">
          <span className="text-sm text-muted-foreground">{shortcut.action}</span>
          <ShortcutKeyCombo
            keys={shortcut.shortcut.keys}
            doubleTap={shortcut.shortcut.doubleTap}
            separatorClassName="mx-0.5 text-[10px] text-muted-foreground"
          />
        </div>
      ))}
    </div>
  )
}
