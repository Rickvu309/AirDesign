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
  const leaves = useRef(false)
  const [open, setOpen] = useState(false)
  const turn = (next: boolean, leaving = false) => {
    leaves.current = leaving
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
        more={more?.(() => turn(false, true))}
        open={open}
        finalFocus={() => (leaves.current ? false : button.current)}
        onClose={() => turn(false)}
      />
    </>
  )
}
