import type { DoomDeck } from "@airdesign/live"
import { CloudOff } from "lucide-react"
import { saveWords, useSaveShown } from "@/editing/save-shown"

export function DeckSaveLine({ client }: { readonly client: Pick<DoomDeck, "status" | "subscribe" | "clearNotices"> }) {
  const { save } = useSaveShown(client)
  return (
    <p
      role="status"
      data-save-status={save}
      className="flex min-w-0 items-center justify-center gap-1 text-xs leading-4 text-muted-foreground"
    >
      {save === "offline" ? <CloudOff aria-hidden="true" className="size-3.5 shrink-0" /> : null}
      <span className="truncate">{saveWords[save]}</span>
    </p>
  )
}
