import { useMemo } from 'react'
import { PINNED_GROUP_KEY } from '../../../../../../shared/sidebar-list/sections/group-keys'
import type { HostSectionRow } from '../../../../../../shared/sidebar-list/hosts/host-section-rows'
import {
  getRepoExecutionHostId,
  getWorktreeExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import type { Worktree } from '../../../../../../shared/worktree/types'
import type { WorktreeOccurrencePlan } from '../../../../../../shared/sidebar-list/lineage/worktree-occurrence-plan'
import type { WorktreeGroupBy } from '../../../../../../shared/sidebar-list/row-types'
import { getWorktreeHostIdentity } from '../../../../../../shared/worktree/host-qualified-identity'
import type { RenderRow } from './render-row'

export type WorktreeItemRow = Extract<HostSectionRow, { type: 'item' }>
export type FolderWorkspaceItemRow = Extract<HostSectionRow, { type: 'folder-workspace' }>

export function isWorktreeItemRow(row: HostSectionRow): row is WorktreeItemRow {
  return row.type === 'item'
}

export function isPinnedWorktreeRow(row: WorktreeItemRow): boolean {
  return row.sectionKey === PINNED_GROUP_KEY
}

export function getRowWorktreeItem(row: HostSectionRow): WorktreeItemRow | undefined {
  return row.type === 'item' ? row : row.type === 'header' ? row.primaryCheckout : undefined
}

export function buildRenderableRows(
  rows: HostSectionRow[],
  occurrencePlan: WorktreeOccurrencePlan<Worktree>,
  visibleWorktrees: readonly Worktree[]
): RenderRow[] {
  const visibleByIdentity = new Map(
    visibleWorktrees.map((worktree) => [getWorktreeHostIdentity(worktree), worktree])
  )
  let mergedRowKey: string | undefined
  return rows.flatMap((row) => {
    if (row.type === 'host-header' || row.type === 'header') {
      mergedRowKey = undefined
    }
    if (row.type === 'item' && row.rowKey === mergedRowKey) {
      return []
    }
    // An aggregate across hosts or a checkout with its own lineage has two distinct roles.
    if (row.type !== 'header' || !row.repo || row.hostRepos) {
      return [row]
    }
    const repo = row.repo
    const hostId = row.hostId ?? getRepoExecutionHostId(repo)
    const primary = occurrencePlan.bySection
      .get(row.key)
      ?.find(
        (entry) =>
          entry.row.isMainWorktree &&
          entry.row.repoId === repo.id &&
          getWorktreeExecutionHostId(entry.row, repo) === hostId &&
          !entry.parent &&
          entry.childCount === 0
      )
    if (!primary) {
      return [row]
    }
    mergedRowKey = primary.key
    return [
      {
        ...row,
        primaryCheckout: {
          type: 'item',
          occurrence: primary,
          rowKey: primary.key,
          sectionKey: primary.sectionKey,
          worktree: visibleByIdentity.get(getWorktreeHostIdentity(primary.row)) ?? primary.row,
          repo,
          depth: 0,
          groupDepth: row.projectGroupDepth ?? 0,
          isLastLineageChild: primary.isLastChild,
          lineageChildCount: 0
        }
      }
    ]
  })
}
export function useRenderableSidebarRows(
  groupBy: WorktreeGroupBy,
  {
    sectionRows,
    occurrencePlan
  }: {
    sectionRows: HostSectionRow[]
    occurrencePlan: WorktreeOccurrencePlan<Worktree>
  },
  visibleWorktrees: readonly Worktree[]
): RenderRow[] {
  return useMemo(
    () =>
      groupBy === 'repo'
        ? buildRenderableRows(sectionRows, occurrencePlan, visibleWorktrees)
        : sectionRows,
    [groupBy, sectionRows, occurrencePlan, visibleWorktrees]
  )
}
