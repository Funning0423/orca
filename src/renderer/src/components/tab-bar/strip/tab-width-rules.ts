// Tabs hug their content compactly (no oversized 144px empty black voids) while hover close reveal pushes neighbors right smoothly.
export const TERMINAL_TAB_CONTAINER_WIDTH_CLASSES =
  'w-max max-w-[240px] min-w-[68px] flex-initial [&>*]:max-w-[240px]'
// Cap intrinsic child widths too, so flex shrink starts from 240px even for very long labels.
export const CONTENT_TAB_CONTAINER_WIDTH_CLASSES =
  'w-max max-w-[240px] min-w-[68px] flex-initial [&>*]:max-w-[240px]'

export const TAB_LABEL_WIDTH_CLASSES = 'tab-label min-w-0 flex-1 truncate'
