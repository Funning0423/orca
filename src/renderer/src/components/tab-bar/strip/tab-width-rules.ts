// Tabs hug their content cleanly down to 144px so hover close reveal pushes neighbors right smoothly.
export const TERMINAL_TAB_CONTAINER_WIDTH_CLASSES =
  'w-max max-w-[300px] min-w-[144px] flex-initial [&>*]:max-w-[300px]'
// Cap intrinsic child widths too, so flex shrink starts from 300px even for very long labels.
export const CONTENT_TAB_CONTAINER_WIDTH_CLASSES =
  'w-max max-w-[300px] min-w-[144px] flex-initial [&>*]:max-w-[300px]'

export const TAB_LABEL_WIDTH_CLASSES = 'tab-label min-w-0 flex-1 truncate'
