import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { airaCopy } from "@/copy/aira-copy"
import { AiraTargetChip } from "@/aira/aira-target-chip"
import type { AiraRequest } from "@/aira/aira-target"

export type QueuedRequest = AiraRequest & { readonly id: number }

export function AiraQueue({
  queued,
  onRemove,
  onSend,
}: {
  queued: readonly QueuedRequest[]
  onRemove: (id: number) => void
  onSend: ((id: number) => void) | undefined
}) {
  if (queued.length === 0) return null
  return (
    <div
      className="mx-3 mb-2 flex shrink-0 flex-col gap-1 rounded-xl border border-line bg-white p-2.5"
      data-aira-queue
    >
      <p className="px-1 text-xs font-medium text-quiet">{airaCopy.queued}</p>
      <ul aria-label={airaCopy.queued} className="max-h-28 overflow-auto">
        {queued.map(({ id, text, target }) => (
          <li key={id} className="flex items-start gap-1 rounded-[var(--shape-control)] px-1 py-0.5">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1 py-1">
              <span className="max-w-full truncate text-[length:var(--type-dense)]" title={text}>
                {text}
              </span>
              {target === undefined ? null : <AiraTargetChip target={target} />}
            </div>
            {onSend === undefined ? null : (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 shrink-0"
                aria-label={airaCopy.sendQueued}
                onClick={() => onSend(id)}
              >
                <EditorIcon name="up" size={14} />
              </Button>
            )}
            <Button
              type="button"
              variant="panel-action"
              size="icon-sm"
              aria-label={airaCopy.removeQueued}
              onClick={() => onRemove(id)}
            >
              <EditorIcon name="x" size={13} />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}
