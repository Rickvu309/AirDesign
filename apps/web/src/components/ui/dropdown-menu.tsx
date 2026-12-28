"use client"

import { useLayoutEffect, useRef } from "react"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { cn } from "@/lib/class-names"
import { OverlayMark } from "@/lib/page-mark"
import { CheckIcon, ChevronRightIcon } from "lucide-react"

function DropdownMenu({ actionsRef, onOpenChange, ...props }: MenuPrimitive.Root.Props) {
  const ownActions = useRef<MenuPrimitive.Root.Actions>(null)
  const actions = actionsRef ?? ownActions
  const escapeClose = useRef(false)
  useLayoutEffect(() => {
    if (!escapeClose.current) return
    escapeClose.current = false
    if (props.open === false) actions.current?.unmount()
  }, [props.open, actions])
  return (
    <MenuPrimitive.Root
      data-slot="dropdown-menu"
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

const triggerLook = {
  default: undefined,
  "field-end":
    "flex w-6 shrink-0 items-center justify-center rounded-r-[var(--shape-control)] border-l border-background text-foreground outline-none",
  "split-end":
    "flex h-8 w-4.5 shrink-0 items-center justify-center rounded-r-lg text-foreground outline-none transition-colors hover:bg-muted aria-expanded:bg-primary/15 aria-expanded:text-[var(--tint-text)]",
  "account-avatar":
    "flex size-11 touch-manipulation items-center justify-center rounded-full select-none [-webkit-tap-highlight-color:transparent] active:bg-line",
}

function DropdownMenuTrigger({
  variant = "default",
  className,
  ...props
}: MenuPrimitive.Trigger.Props & { variant?: keyof typeof triggerLook }) {
  const look = triggerLook[variant]
  return (
    <MenuPrimitive.Trigger
      data-slot="dropdown-menu-trigger"
      className={look ? cn(look, className) : className}
      {...props}
    />
  )
}

function DropdownMenuContent({
  variant = "default",
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  anchor,
  className,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<MenuPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset" | "anchor"> & {
    variant?: "default" | "editor"
  }) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        className="isolate z-50 outline-none"
        anchor={anchor}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
      >
        <OverlayMark />
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          className={cn(
            "z-50 max-h-(--available-height) w-(--anchor-width) min-w-32 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground ring-1 ring-foreground/10 outline-none transition-[opacity,scale] duration-150 ease-out data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 data-closed:overflow-hidden data-instant:transition-none",
            variant === "editor"
              ? "overscroll-contain rounded-xl bg-foreground p-1.5 text-white shadow-dark-overlay ring-0 duration-0"
              : "shadow-md",
            className,
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  )
}

function DropdownMenuGroup({ ...props }: MenuPrimitive.Group.Props) {
  return <MenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />
}

function DropdownMenuLabel({
  className,
  inset,
  variant = "default",
  ...props
}: MenuPrimitive.GroupLabel.Props & {
  inset?: boolean
  variant?: "default" | "caption"
}) {
  return (
    <MenuPrimitive.GroupLabel
      data-slot="dropdown-menu-label"
      data-inset={inset}
      className={cn(
        "px-1.5 py-1 text-xs font-medium text-muted-foreground data-inset:pl-7",
        variant === "caption" && "text-[length:var(--type-caption)]",
        className,
      )}
      {...props}
    />
  )
}

const editorRow =
  "h-8 gap-2.5 rounded-md py-0 pr-2.5 pl-2 text-[length:var(--type-dense)] text-white focus:bg-quiet focus:text-white not-data-[variant=destructive]:focus:**:text-white"

const itemLook =
  "group/dropdown-menu-item relative flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-inset:pl-7 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: MenuPrimitive.Item.Props & {
  inset?: boolean
  variant?: "default" | "destructive" | "editor" | "editor-tall" | "quiet"
}) {
  return (
    <MenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      className={cn(
        itemLook,
        "not-data-[variant=destructive]:focus:**:text-accent-foreground data-[variant=destructive]:text-danger-text data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-danger-text dark:data-[variant=destructive]:focus:bg-destructive/20 data-[variant=destructive]:*:[svg]:text-danger-text",
        (variant === "editor" || variant === "editor-tall") && editorRow,
        variant === "editor-tall" && "h-auto items-start py-1.5",
        variant === "quiet" && "px-1.5 text-xs text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}

function DropdownMenuSub({ ...props }: MenuPrimitive.SubmenuRoot.Props) {
  return <MenuPrimitive.SubmenuRoot data-slot="dropdown-menu-sub" {...props} />
}

function DropdownMenuSubTrigger({ className, children, ...props }: MenuPrimitive.SubmenuTrigger.Props) {
  return (
    <MenuPrimitive.SubmenuTrigger
      data-slot="dropdown-menu-sub-trigger"
      className={cn(itemLook, "data-popup-open:bg-accent data-popup-open:text-accent-foreground", className)}
      {...props}
    >
      {children}
      <ChevronRightIcon className="-mr-0.5 ml-auto text-muted-foreground" />
    </MenuPrimitive.SubmenuTrigger>
  )
}

function DropdownMenuRadioGroup({ ...props }: MenuPrimitive.RadioGroup.Props) {
  return <MenuPrimitive.RadioGroup data-slot="dropdown-menu-radio-group" {...props} />
}

function DropdownMenuRadioItem({
  className,
  children,
  inset,
  variant = "default",
  ...props
}: MenuPrimitive.RadioItem.Props & {
  inset?: boolean
  variant?: "default" | "editor"
}) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      data-inset={inset}
      className={cn(
        "relative flex cursor-default items-center gap-1.5 rounded-md py-1 pr-8 pl-1.5 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:pl-7 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        variant === "editor" && editorRow,
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "pointer-events-none absolute right-2 flex items-center justify-center",
          variant === "editor" && "hidden",
        )}
        data-slot="dropdown-menu-radio-item-indicator"
      >
        <MenuPrimitive.RadioItemIndicator>
          <CheckIcon />
        </MenuPrimitive.RadioItemIndicator>
      </span>
      {children}
    </MenuPrimitive.RadioItem>
  )
}

function DropdownMenuSeparator({
  className,
  variant = "default",
  ...props
}: MenuPrimitive.Separator.Props & { variant?: "default" | "editor" }) {
  return (
    <MenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("-mx-1 my-1 h-px bg-border", variant === "editor" && "bg-quiet/60", className)}
      {...props}
    />
  )
}

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
}
