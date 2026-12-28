import type * as doom from "@airdesign/doom"
import { ActionPill } from "@/components/ui/action-pill"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"

const words = filmCopy.screens

export function tellSwap(
  lines: readonly string[],
  node: doom.NodeId | undefined,
  look: (node: doom.NodeId) => void,
): void {
  toast.notice(
    (_, close) => (
      <ActionPill
        text={lines.join(" ")}
        action={node === undefined ? words.read : words.look}
        onAct={() => {
          close()
          if (node !== undefined) look(node)
        }}
      />
    ),
    { id: "screen-swap" },
  )
}
