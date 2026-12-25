import type { Ref } from "react"
import { Button } from "@/components/ui/button"
import { sizesCopy } from "@/copy/sizes-copy"

export function EverySizeButton({
  ref,
  open,
  onOpen,
}: {
  readonly ref: Ref<HTMLButtonElement>
  readonly open: boolean
  readonly onOpen: (open: boolean) => void
}) {
  return (
    <Button
      ref={ref}
      type="button"
      variant="outline-toggle"
      size="dense-press"
      aria-pressed={open}
      data-every-size
      onClick={() => onOpen(!open)}
    >
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        className="size-4"
        aria-hidden="true"
      >
        <rect x="1.7" y="1.7" width="5" height="12.6" rx="1" />
        <rect x="9" y="1.7" width="5.3" height="5.3" rx="1" />
        <rect x="9" y="9.6" width="5.3" height="4.7" rx="1" />
      </svg>
      {sizesCopy.button}
    </Button>
  )
}
