import { useSyncExternalStore } from 'react'
import { useAppStore } from '@/store/index'

const STORAGE_KEY = 'orca.statusBarDocked'

const listeners = new Set<() => void>()

function readInitialDocked(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

let statusBarDocked = readInitialDocked()

function notify(): void {
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getStatusBarDocked(): boolean {
  return statusBarDocked
}

export function setStatusBarDocked(next: boolean): void {
  if (statusBarDocked === next) {
    return
  }
  statusBarDocked = next
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? 'true' : 'false')
  } catch {
    // Ignore storage restriction errors in isolated sandboxes.
  }
  notify()
}

export function useStatusBarDocked(): boolean {
  return useSyncExternalStore(subscribe, getStatusBarDocked, () => false)
}

/** Whether the full-width bottom status strip is currently rendered instead of folded into the sidebar footer. */
export function useBottomStatusBarRendered(): boolean {
  const statusBarVisible = useAppStore((s) => s.statusBarVisible)
  const docked = useStatusBarDocked()
  return statusBarVisible && docked
}
