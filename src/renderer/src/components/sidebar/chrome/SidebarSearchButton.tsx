import { Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '@/store/index'
import { useTranslate } from '@/i18n/use-translate'
import { useBotsEnabled } from '@/lib/bot-catalog'
import { useShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { SIDEBAR_NAV_DIMMED_ICON_CLASS_NAME } from './sidebar-nav-controls'

export function SidebarSearchButton({ inert = false }: { inert?: boolean }): React.JSX.Element {
  const t = useTranslate()
  useTranslation()
  const botsEnabled = useBotsEnabled()
  const worktreePaletteShortcutCombos = useShortcutKeyComboDetails('worktree.palette')
  const openModal = useAppStore((s) => s.openModal)
  return (
    <button
      type="button"
      data-sidebar-search-trigger=""
      inert={inert || undefined}
      onClick={() => openModal('worktree-palette')}
      aria-label={
        botsEnabled
          ? t('bots.palette.sidebarSearchLabel', 'Search bots, workspaces, and browser tabs')
          : t('auto.components.sidebar.SidebarNav.0c3395fd32', 'Search worktrees and browser tabs')
      }
      className="group flex min-w-0 flex-1 items-center rounded-full bg-worktree-sidebar-foreground/[0.05] p-0 text-left text-[12.5px] font-normal tracking-tight text-worktree-sidebar-foreground/65 transition-colors hover:bg-worktree-sidebar-foreground/[0.08] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
    >
      <span
        data-sidebar-search-inner=""
        className="flex h-full w-full min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap ps-2.5"
      >
        <Search
          className={`size-[15px] shrink-0 ${SIDEBAR_NAV_DIMMED_ICON_CLASS_NAME}`}
          strokeWidth={1.85}
        />
        <span className="min-w-0 flex-1 overflow-hidden whitespace-nowrap">
          {t('auto.components.sidebar.SidebarNav.80611a8b10', 'Search')}
        </span>
        <span
          data-sidebar-search-shortcut=""
          className="pointer-events-none absolute right-2.5 hidden items-center gap-1 group-hover:flex group-focus-within:flex"
        >
          {worktreePaletteShortcutCombos.map((combo) => (
            <ShortcutKeyCombo
              key={combo.keys.join('-')}
              keys={combo.keys}
              doubleTap={combo.doubleTap}
              className="inline-flex gap-0.5"
              keyCapClassName="min-w-4 border-worktree-sidebar-border/80 bg-worktree-sidebar-foreground/8 px-1 py-px text-[9px] text-worktree-sidebar-foreground/55 shadow-none"
              separatorClassName="text-[9px] text-worktree-sidebar-foreground/45"
            />
          ))}
        </span>
      </span>
    </button>
  )
}
