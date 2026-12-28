import { useRef, useState, type ComponentProps, type ReactNode } from "react"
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
  look,
  more,
  onOpen,
}: {
  readonly client: LiveView
  readonly deck: string
  readonly name: string
  readonly live: boolean
  readonly start: { readonly share?: ShareState }
  readonly look?: ComponentProps<typeof Button>
  readonly more?: (close: () => void) => ReactNode
  readonly onOpen?: (open: boolean) => void
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const turn = (next: boolean) => {
    setOpen(next)
    onOpen?.(next)
  }
  const view = useViewWhile(client, open)
  const shared = useShare(deck, view.rev, live, start)
  return (
    <>
      <Button
        ref={button}
        type="button"
        variant="outline-field"
        size="dialog-press"
        {...look}
        onClick={() => {
          shared.reload()
          turn(true)
        }}
      >
        {look?.children ?? templateCopy.share}
      </Button>
      <ShareDialog
        deckName={name}
        view={view}
        share={shared.share}
        failed={shared.failed}
        onRetry={shared.reload}
        actions={shared.actions}
        more={more?.(() => turn(false))}
        open={open}
        finalFocus={button}
        onClose={() => turn(false)}
      />
    </>
  )
}
