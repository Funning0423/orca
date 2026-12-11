import { useCallback, useLayoutEffect, useMemo, useState, type RefObject } from 'react'
import { useMeasuredWidth } from '../../../right-sidebar/layout/right-sidebar-measured-width'
import { nativeChatColumnWidthBucket } from '../../appearance/native-chat-appearance-style'
import { useNativeChatStoreAppearanceStyle } from '../../appearance/use-native-chat-store-appearance-style'

export function useNativeChatRowTypography(
  contentRef: RefObject<HTMLDivElement | null>,
  isVisible: boolean
) {
  const [columnWidthPx, setColumnWidthPx] = useState<number | null>(null)
  const commitWidth = useCallback((width: number | null) => {
    setColumnWidthPx(nativeChatColumnWidthBucket(width))
  }, [])
  const measureWidth = useMeasuredWidth(commitWidth)
  useLayoutEffect(() => {
    if (!isVisible) {
      return
    }
    measureWidth(contentRef.current)
    return () => measureWidth(null)
  }, [contentRef, isVisible, measureWidth])
  const style = useNativeChatStoreAppearanceStyle(columnWidthPx)
  const lineHeightPx = style['--chat-estimated-line-height']
  const charsPerLine = style['--chat-estimated-chars-per-line']
  const spacingScale = style['--chat-estimated-spacing-scale']
  const typography = useMemo(
    () => ({ lineHeightPx, charsPerLine, spacingScale }),
    [lineHeightPx, charsPerLine, spacingScale]
  )
  return typography
}
