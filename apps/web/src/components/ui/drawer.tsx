import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { useRef, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { productCopy } from "@/copy/product-copy"
import { OverlayMark } from "@/lib/page-mark"

export function Drawer({
  open,
  onOpenChange,
  onClosed,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onClosed?: () => void
  children: ReactNode
}) {
  const popup = useRef<HTMLDivElement>(null)
  return (
    <DrawerPrimitive.Root
      open={open}
      onOpenChange={(next) => onOpenChange(next)}
      onOpenChangeComplete={(shown) => {
        if (!shown) onClosed?.()
      }}
    >
      <DrawerPrimitive.VirtualKeyboardProvider>
        <DrawerPrimitive.Portal>
          <DrawerPrimitive.Backdrop className="fixed inset-0 z-50 bg-black opacity-[calc(0.3*(1-var(--drawer-swipe-progress,0)))] transition-opacity duration-400 ease-[var(--curve-panel)] data-ending-style:opacity-0 data-ending-style:duration-250 data-starting-style:opacity-0 data-swiping:duration-0" />
          <DrawerPrimitive.Viewport className="fixed inset-0 z-50 flex items-end">
            <DrawerPrimitive.Popup
              ref={popup}
              initialFocus={popup}
              data-slot="drawer"
              className="-mb-12 flex max-h-[calc(100dvh-env(safe-area-inset-top)+1.5rem)] w-full [transform:translateY(var(--drawer-swipe-movement-y))] flex-col rounded-t-2xl bg-background pb-12 text-foreground outline-none transition-transform duration-400 ease-[var(--curve-panel)] data-ending-style:[transform:translateY(100%)] data-ending-style:duration-250 data-starting-style:[transform:translateY(100%)] data-swiping:duration-0 data-swiping:select-none"
            >
              <OverlayMark />
              <span aria-hidden="true" className="mx-auto mt-2 mb-1 h-1 w-9 shrink-0 rounded-full bg-field-edge" />
              <DrawerPrimitive.Content className="min-h-0 overflow-y-auto overscroll-contain px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                <DrawerPrimitive.Close className="sr-only">{productCopy.close}</DrawerPrimitive.Close>
                {children}
              </DrawerPrimitive.Content>
            </DrawerPrimitive.Popup>
          </DrawerPrimitive.Viewport>
        </DrawerPrimitive.Portal>
      </DrawerPrimitive.VirtualKeyboardProvider>
    </DrawerPrimitive.Root>
  )
}

export function DrawerTitle({ hidden = false, children }: { hidden?: boolean; children: ReactNode }) {
  return (
    <DrawerPrimitive.Title
      className={hidden ? "sr-only" : "text-[length:var(--type-section)] leading-5.5 font-semibold"}
    >
      {children}
    </DrawerPrimitive.Title>
  )
}

export function ConfirmationDrawer({
  title,
  body,
  action,
  busy,
  ready,
  leaving,
  children,
  onCancel,
  onConfirm,
}: {
  title: ReactNode
  body: ReactNode
  action: ReactNode
  busy: boolean
  ready: boolean
  leaving: boolean
  children: ReactNode
  onCancel: () => void
  onConfirm: () => void
}) {
  const [open, setOpen] = useState(true)
  return (
    <Drawer open={open && !leaving} onOpenChange={setOpen} onClosed={onCancel}>
      <DrawerTitle>{title}</DrawerTitle>
      <DrawerPrimitive.Description className="mt-1.5 text-[length:var(--type-dense)] leading-[var(--leading-body)] text-muted-foreground">
        {body}
      </DrawerPrimitive.Description>
      {children}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline-field"
          size="dialog"
          className="h-12"
          disabled={busy}
          onClick={() => setOpen(false)}
        >
          {productCopy.cancel}
        </Button>
        <Button type="button" size="dialog" className="h-12" disabled={busy || !ready} onClick={onConfirm}>
          {action}
        </Button>
      </div>
    </Drawer>
  )
}
