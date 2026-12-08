import { useLayoutEffect, useRef } from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { cn } from "@/lib/class-names"
import { OverlayMark } from "@/lib/page-mark"

function Popover({ actionsRef, onOpenChange, ...props }: PopoverPrimitive.Root.Props) {
  const ownActions = useRef<PopoverPrimitive.Root.Actions>(null)
  const actions = actionsRef ?? ownActions
  const escapeClose = useRef(false)
  useLayoutEffect(() => {
    if (!escapeClose.current) return
    escapeClose.current = false
    if (props.open === false) actions.current?.unmount()
  }, [props.open, actions])
  return (
    <PopoverPrimitive.Root
      data-slot="popover"
      {...props}
      actionsRef={actions}
      onOpenChange={(open, details) => {
        onOpenChange?.(open, details)
        const instantEscape = !open && !details.isCanceled && details.reason === "escape-key"
        escapeClose.current = instantEscape && props.open !== undefined
        if (instantEscape && props.open === undefined) actions.current?.unmount()
      }}
    />
  )
}

function PopoverTrigger({ ...props }: PopoverPrimitive.Trigger.Props) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
}

function PopoverContent({
  className,
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  anchor,
  rise = false,
  ...props
}: PopoverPrimitive.Popup.Props &
  Pick<PopoverPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset" | "anchor"> & {
    readonly rise?: boolean
  }) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        anchor={anchor}
        className={cn("isolate z-50", rise && "flex h-0 flex-col justify-end")}
      >
        <OverlayMark />
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={cn(
            "z-50 flex w-72 origin-(--transform-origin) flex-col gap-2.5 rounded-lg bg-popover p-2.5 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden transition-[opacity,scale] duration-150 ease-out data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 data-instant:transition-none",
            rise && "max-h-(--available-height) shrink-0 overflow-y-auto",
            className,
          )}
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  )
}

export { Popover, PopoverContent, PopoverTrigger }
