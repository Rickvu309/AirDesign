import type * as doom from "@airdesign/doom"
import { useId } from "react"
import { Button } from "@/components/ui/button"
import { designCopy } from "@/copy/design-copy"
import { colorFileCopy } from "@/copy/color-copy"
import { pictureCopy } from "@/copy/picture-copy"
import { useOpenProduct } from "@/lib/open-product"

export function BrandColor(props: {
  readonly color: doom.Hex
  readonly loading: boolean
  readonly onApply: () => void
}) {
  const product = useOpenProduct()
  const pendingId = useId()
  return (
    <div data-brand-color={props.color}>
      <div className="flex min-h-6 items-center gap-2">
        <span
          aria-hidden="true"
          className="size-4 shrink-0 rounded-sm shadow-[0px_0px_0px_1px_var(--field-edge)]"
          style={{ background: props.color }}
        />
        <span className="min-w-0 flex-1 truncate text-[length:var(--type-dense)]">{pictureCopy.brandColor}</span>
        <Button
          type="button"
          variant="ghost"
          size="panel-caption"
          title={colorFileCopy[product].applyLabel(props.color)}
          aria-describedby={props.loading ? pendingId : undefined}
          focusableWhenDisabled
          disabled={props.loading}
          onClick={props.onApply}
        >
          {colorFileCopy[product].apply}
        </Button>
      </div>
      <p id={pendingId} role="status" className="mt-1 text-xs text-muted-foreground empty:sr-only">
        {props.loading ? designCopy.themeBlocksPending : null}
      </p>
    </div>
  )
}
