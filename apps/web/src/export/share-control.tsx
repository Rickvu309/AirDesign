import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { templateCopy } from "@/copy/template-copy"
import { ShareDialog } from "@/export/share-dialog"
import type { ShareState } from "@/export/share-state"
import { useShare } from "@/export/use-share"
import { useViewWhile, type LiveView } from "@/lib/doom-slice"

export function ShareControl({
  client,
  deck,
  name,
  live,
  start,
}: {
  readonly client: LiveView
  readonly deck: string
  readonly name: string
  readonly live: boolean
  readonly start: { readonly share?: ShareState }
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const view = useViewWhile(client, open)
  const shared = useShare(deck, view.rev, live, start)
  return (
    <>
      <Button
        ref={button}
        type="button"
        variant="outline-field"
        size="dialog-press"
        onClick={() => {
          shared.reload()
          setOpen(true)
        }}
      >
        {templateCopy.share}
      </Button>
      <ShareDialog
        deckName={name}
        view={view}
        share={shared.share}
        failed={shared.failed}
        onRetry={shared.reload}
        actions={shared.actions}
        open={open}
        finalFocus={button}
        onClose={() => setOpen(false)}
      />
    </>
  )
}
