import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { airaCopy } from "@/copy/aira-copy"
import type { AiraTarget } from "@/aira/aira-target"

export function AiraTargetChip({ target, onRemove }: { target: AiraTarget; onRemove?: () => void }) {
  return (
    <span
      className="inline-flex w-fit max-w-full items-center gap-1.5 rounded-[var(--shape-control)] bg-white px-2 py-1 text-xs leading-5 font-medium text-foreground shadow-[0_0_0_1px_var(--line)]"
      data-aira-target
    >
      <EditorIcon name="slide" size={14} tone="quiet" />
      <span className="truncate">{target.label}</span>
      {onRemove === undefined ? null : (
        <Button
          type="button"
          variant="panel-action"
          size="icon-xs"
          className="-my-1 -mr-1"
          aria-label={airaCopy.removeTarget}
          onClick={onRemove}
        >
          <EditorIcon name="x" size={12} />
        </Button>
      )}
    </span>
  )
}
