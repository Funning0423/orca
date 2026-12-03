import { useDockMagnification } from '@/hooks/use-dock-magnification'

export function useSidebarRowMagnification(
  itemSelector: string
): React.RefObject<HTMLDivElement | null> {
  return useDockMagnification<HTMLDivElement>({
    axis: 'y',
    anchor: 'center',
    amplitude: 0.24,
    influenceRadius: 56,
    pushFactor: 1,
    edgeInsetPx: 0,
    fitViewport: true,
    liftPx: 0,
    itemSelector,
    wholeItemInfluence: true,
    freezeOnPress: true
  })
}
