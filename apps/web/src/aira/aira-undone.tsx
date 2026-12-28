import { undoStaysNote } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"
import type { AiraExchange } from "@/aira/aira-chat"
import { EditorIcon } from "@/components/ui/editor-icons"
import { agentRunsCopy } from "@/copy/agent-runs-copy"
import { airaCopy } from "@/copy/aira-copy"
import { cn } from "@/lib/class-names"

export const staysOf = (exchange: AiraExchange) =>
  undoStaysNote("Aira", {
    kept: exchange.kept ?? [],
    later: exchange.later ?? [],
    left: exchange.left ?? [],
    waiting: exchange.waiting ?? [],
  })

export function undoneNote(exchange: AiraExchange): string {
  const files = new Set(exchange.others?.map(({ deck }) => deck)).size
  return [staysOf(exchange), files === 0 ? "" : airaCopy.othersNotUndone(files)].filter(Boolean).join(" ")
}

export function Undone({ stays }: { readonly stays: string }) {
  const plain = stays === ""
  return (
    <p
      className={cn("flex min-h-6 gap-1.5 text-xs text-muted-foreground", plain ? "items-center" : "items-start py-1")}
      data-aira-undone
    >
      <EditorIcon name="undo" size={13} className={plain ? "shrink-0" : "mt-px shrink-0"} />
      <span>
        {airaCopy.undone}
        {plain ? null : ` ${stays}`}
      </span>
    </p>
  )
}

export function UndoFailed({ reason }: { readonly reason: NonNullable<AiraExchange["undoFailed"]> }) {
  return (
    <p className="flex min-h-6 items-center text-xs text-muted-foreground" data-undo-failed>
      {reason === "size"
        ? agentRunsCopy.undoTooLarge
        : reason === "expired"
          ? agentRunsCopy.undoTooOld(limits.undoDays)
          : airaCopy.undoFailed}
    </p>
  )
}

export function UndoStays({ stays }: { readonly stays: string }) {
  return (
    <p className="flex min-h-6 items-center py-1 text-xs text-pretty text-muted-foreground" data-undo-stays>
      {stays}
    </p>
  )
}

export function UndoRefused() {
  return (
    <p className="flex min-h-6 items-center text-xs text-muted-foreground" data-undo-refused>
      {airaCopy.undoRefused}
    </p>
  )
}
