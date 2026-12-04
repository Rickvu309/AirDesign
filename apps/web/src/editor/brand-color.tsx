import type * as doom from "@airdesign/doom"
import { Button } from "@/components/ui/button"
import { pictureCopy } from "@/copy/picture-copy"

export function BrandColor(props: { readonly color: doom.Hex; readonly onApply: () => void }) {
  return (
    <div data-brand-color={props.color} className="flex min-h-6 items-center gap-2">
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
        title={pictureCopy.applyBrandColor(props.color)}
        onClick={props.onApply}
      >
        {pictureCopy.applyToDeck}
      </Button>
    </div>
  )
}
