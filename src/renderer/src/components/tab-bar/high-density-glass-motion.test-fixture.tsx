import { useState } from 'react'
import { ChevronDown, Sparkles } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useDockMagnification } from '@/hooks/use-dock-magnification'
import { useAppStore } from '@/store'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import { FIXTURE_PROJECT_WORKTREE } from '../native-chat/native-chat-active-window-data'
import { SHARED_STORE, TWO_TABS } from './tab-bar-apple-glass-showcase.test-fixture'
import { setupTenFixGlass } from './apple-glass-ten-fix-scenes.test-fixture'

const BRANCH_SLUGS = [
  'chat-tabbar-glass-polish',
  'sidebar-two-stage-motion',
  'concentric-pill-tokens',
  'right-sidebar-glass-card',
  'macos-vibrancy-luma-sync',
  'virtual-scroll-anchor-fix',
  'dock-magnification-bounds'
] as const

export const THREE_TABS = [
  ...TWO_TABS,
  {
    ...TWO_TABS[1]!,
    id: 'tab-tidy',
    entityId: 'session-tab-tidy',
    label: 'Tidy-up',
    sortOrder: 2
  }
]

export const HIGH_DENSITY_WORKTREES = Array.from({ length: 28 }, (_, index) => ({
  ...FIXTURE_PROJECT_WORKTREE,
  id: `hd-wt-${index + 1}`,
  branch: `${BRANCH_SLUGS[index % BRANCH_SLUGS.length]}-${index + 1}`
}))

export const RICH_CHAT_TURNS = Array.from({ length: 16 }, (_, index) => ({
  id: `turn-${index + 1}`,
  role: index % 2 === 0 ? ('assistant' as const) : ('user' as const),
  title:
    index % 2 === 0
      ? `独立复验结论 #${index + 1}：双阶段几何动效与同心药丸验收报告`
      : `请核对第 ${index + 1} 轮真机截图中的折叠态垂直胶囊居中与顶栏外边距`,
  body:
    index % 2 === 0
      ? '左栏共用单一玻璃轮廓。收起时先从右向左缩回折叠图标栏宽度，再从下往上收短回紧凑垂直图标胶囊；展开时先从上往下伸长高度，再从左向右推出展开模块内容。全程保持 opacity: 1，内部锁定展开宽度且暂停嵌套 backdrop-filter 重采样以确保 60fps 零掉帧。'
      : '请确保窗口左缘→竖胶囊左缘 == 竖胶囊右缘→主卡左缘 == 主卡右缘→右卡左缘 == 右卡右缘→窗口右缘 == 8px，且顶栏三处药丸四边统一 3px 同心内缩。',
  code:
    index % 4 === 0
      ? 'const gap = 8; // --orca-shell-gap\nconst pill = 32; // --orca-pill-height\nconst railCol = gap + pill + gap / 2; // 44px'
      : null
}))

const GLASS_RAIL_SETTINGS = {
  liquidGlassBackground: true,
  experimentalAppRail: true,
  experimentalActivityCenter: true,
  showTitlebarAppName: false,
  showTasksButton: true,
  showAutomationsButton: true,
  showMobileButton: true,
  showArtifactsButton: false,
  showSkillsButton: false,
  showPluginsButton: false
}

export const HIGH_DENSITY_STORE = {
  ...SHARED_STORE,
  sidebarOpen: false,
  rightSidebarOpen: true,
  settings: {
    ...getDefaultSettings('/synthetic'),
    ...GLASS_RAIL_SETTINGS
  }
}

export function setupHighDensityGlass(dark: boolean): void {
  const ink = dark ? 'light' : 'dark'
  setupTenFixGlass({
    headerInk: ink,
    searchInk: ink,
    sidebarInk: ink,
    footerInk: ink,
    tabsInk: ink
  })
  useAppStore.setState((state) => ({
    sidebarOpen: false,
    rightSidebarOpen: true,
    settings: {
      ...(state.settings ?? getDefaultSettings('/synthetic')),
      ...GLASS_RAIL_SETTINGS
    }
  }))
}

export function ComposerPopoverDock() {
  const [open, setOpen] = useState(false)
  const dockRef = useDockMagnification<HTMLDivElement>({
    amplitude: 0.14,
    influenceRadius: 84,
    freezeOnPress: true
  })

  return (
    <div
      data-native-chat-root="true"
      className="native-chat-composer-floating mx-auto mt-auto flex w-full max-w-[660px] shrink-0 flex-col gap-2 rounded-2xl border border-border/70 bg-background/88 px-3.5 py-2.5 shadow-sm"
    >
      <div className="text-[13px] text-muted-foreground">继续，验证弹窗零漂移与间距…</div>
      <div ref={dockRef} data-native-chat-composer-toolbar="" className="flex items-center gap-1.5">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              data-dock-magnify-item=""
              data-composer-motion-item=""
              data-test-model-trigger=""
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/60 bg-background/80 px-2.5 text-[12px] font-medium text-foreground shadow-xs"
            >
              <Sparkles className="size-3.5 text-muted-foreground" />
              <span>Gemini 4 Neon XHigh</span>
              <ChevronDown className="size-3 text-muted-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" align="start" data-test-model-popover="" className="w-[248px]">
            <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">模型选择</div>
            {['Gemini 4 Neon XHigh', 'Gemini 4 Carbon High', 'Codex 5.4'].map((model) => (
              <div
                key={model}
                className="flex items-center justify-between rounded-md px-2 py-1.5 text-[12.5px] text-foreground hover:bg-accent"
              >
                <span>{model}</span>
                {model === 'Gemini 4 Neon XHigh' ? (
                  <span className="text-[11px] text-primary">已选</span>
                ) : null}
              </div>
            ))}
          </PopoverContent>
        </Popover>
        <button
          type="button"
          data-dock-magnify-item=""
          data-composer-motion-item=""
          className="inline-flex h-7 items-center rounded-full border border-border/60 bg-background/80 px-2.5 text-[12px] text-muted-foreground"
        >
          完整访问
        </button>
      </div>
    </div>
  )
}
