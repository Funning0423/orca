'use client'

import * as React from 'react'
import type { VariantProps } from 'class-variance-authority'
import * as ToggleGroupPrimitive from 'radix-ui/toggle-group'

import { cn } from '@/lib/class-names'
import { toggleVariants } from '@/components/ui/toggle'

type ToggleGroupVariantProps = Omit<VariantProps<typeof toggleVariants>, 'variant'> & {
  variant?:
    | VariantProps<typeof toggleVariants>['variant']
    | 'segmented-card'
    | 'segmented-pill'
    | 'underline'
}

const ToggleGroupContext = React.createContext<
  ToggleGroupVariantProps & {
    spacing?: number
    density?: 'default' | 'compact'
  }
>({
  size: 'default',
  variant: 'default',
  spacing: 0
})

function ToggleGroup({
  className,
  variant,
  size,
  spacing = 0,
  density = 'default',
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root> &
  ToggleGroupVariantProps & {
    spacing?: number
    density?: 'default' | 'compact'
  }) {
  const contextValue = React.useMemo(
    () => ({ variant, size, spacing, density }),
    [variant, size, spacing, density]
  )

  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      style={{ '--gap': spacing } as React.CSSProperties}
      className={cn(
        'group/toggle-group flex w-fit items-center gap-[--spacing(var(--gap))] rounded-md data-[spacing=default]:data-[variant=outline]:shadow-xs',
        variant === 'segmented-card' && 'grid w-full grid-cols-2 rounded-[9px] bg-muted p-[2px]',
        variant === 'segmented-pill' && 'shrink-0 rounded-[9px] bg-foreground/7 p-[2px]',
        // A rail page's view row: flush tabs sharing the toolbar's bottom hairline.
        variant === 'underline' && 'h-full shrink-0 items-stretch gap-4.5 rounded-none',
        className
      )}
      {...props}
    >
      <ToggleGroupContext.Provider value={contextValue}>{children}</ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  )
}

function ToggleGroupItem({
  className,
  children,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item> & ToggleGroupVariantProps) {
  const context = React.useContext(ToggleGroupContext)
  const selectedVariant = context.variant || variant

  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      data-variant={selectedVariant}
      data-size={context.size || size}
      data-spacing={context.spacing}
      className={cn(
        toggleVariants({
          variant:
            selectedVariant === 'segmented-card' ||
            selectedVariant === 'segmented-pill' ||
            selectedVariant === 'underline'
              ? 'default'
              : selectedVariant,
          size: context.size || size
        }),
        'w-auto min-w-0 shrink-0 px-3 focus:z-10 focus-visible:z-10',
        context.density === 'compact' ? 'data-[size=xs]:px-1' : 'data-[size=xs]:px-2',
        'data-[spacing=0]:rounded-none data-[spacing=0]:shadow-none data-[spacing=0]:first:rounded-l-md data-[spacing=0]:last:rounded-r-md data-[spacing=0]:data-[variant=outline]:border-l-0 data-[spacing=0]:data-[variant=outline]:first:border-l',
        // Selection luminance ceiling: never brighter than --chat-canvas; concentric 7px radius inside 9px track.
        selectedVariant === 'segmented-card' &&
          'h-7 rounded-[7px] border-0 bg-transparent text-muted-foreground shadow-none hover:bg-foreground/[0.04] hover:text-foreground data-[state=on]:bg-(--orca-selection-bg) data-[state=on]:text-foreground data-[state=on]:shadow-[0_1px_2px_rgb(0_0_0/0.06),0_0_0_0.5px_var(--orca-selection-border)]',
        // Compact pill for a block header: 20px segments, same luminance-capped thumb.
        selectedVariant === 'segmented-pill' &&
          'h-5 rounded-[7px] border-0 bg-transparent px-2 text-xs font-normal text-muted-foreground shadow-none hover:bg-transparent hover:text-foreground data-[state=on]:bg-(--orca-selection-bg) data-[state=on]:text-foreground data-[state=on]:shadow-[0_1px_2px_rgb(0_0_0/0.05),0_0_0_0.5px_var(--orca-selection-border)]',
        selectedVariant === 'underline' && RAIL_UNDERLINE_ITEM_CLASS,
        className
      )}
      {...props}
    >
      {children}
    </ToggleGroupPrimitive.Item>
  )
}

/**
 * One underline view item: full band height, 2px bar on the band's bottom hairline when on. Exported so a page's
 * navigation row (buttons with aria-current) looks identical to a view row.
 */
const RAIL_UNDERLINE_ITEM_CLASS =
  "relative h-full gap-1.5 rounded-none border-0 bg-transparent px-0 text-xs font-medium text-muted-foreground shadow-none hover:bg-transparent hover:text-foreground focus-visible:ring-inset data-[state=on]:bg-transparent data-[state=on]:text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-t-sm after:bg-transparent after:content-[''] data-[state=on]:after:bg-foreground aria-[current=page]:text-foreground aria-[current=page]:after:bg-foreground"

export { ToggleGroup, ToggleGroupItem, RAIL_UNDERLINE_ITEM_CLASS }
