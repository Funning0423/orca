const MAX_REVEAL_ROWS = 24
const SECTION_HEADER = '[data-sidebar-section-header]'
const ROW_SELECTOR = [
  SECTION_HEADER,
  '[data-bot-panel-row]',
  '[data-bot-sidebar-chat]',
  '[data-repo-header-id]',
  '[data-worktree-card-surface]:not([data-repo-header-id] *, [data-worktree-card-surface] *)',
  '[data-sidebar-footer-toolbar]'
].join(', ')

/** Collect viewport-visible sidebar rows in top-to-bottom visual order for deterministic p-driven Y settlement. */
export function collectSidebarRevealRows(column: HTMLElement): HTMLElement[] {
  const stage = column.querySelector<HTMLElement>('[data-sidebar-motion-stage]')
  if (!stage) {
    return []
  }
  const stageRect = stage.getBoundingClientRect()
  const limitBottom = stageRect.bottom > stageRect.top ? stageRect.bottom + 32 : window.innerHeight
  const rows: HTMLElement[] = []
  for (const node of stage.querySelectorAll<HTMLElement>(ROW_SELECTOR)) {
    const rect = node.getBoundingClientRect()
    if (rect.height <= 0 || rect.bottom < stageRect.top - 16 || rect.top > limitBottom) {
      continue
    }
    rows.push(node)
    if (rows.length >= MAX_REVEAL_ROWS) {
      break
    }
  }
  return rows
}
