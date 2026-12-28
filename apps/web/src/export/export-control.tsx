import { useRef, type Ref } from "react"
import { Button } from "@/components/ui/button"
import { templateCopy } from "@/copy/template-copy"
import type { ExportFlow } from "@/export/export-flow"
import { PrintSheet } from "@/export/print-sheet"
import { ShareDialog } from "@/export/share-dialog"
import type { ShareState } from "@/export/share-state"
import { useShare } from "@/export/use-share"
import { useViewWhile } from "@/lib/doom-slice"

function ShareButton({ onClick, ref }: { readonly onClick: () => void; readonly ref: Ref<HTMLButtonElement> }) {
  return (
    <Button ref={ref} type="button" variant="signature" size="dense-press" onClick={onClick}>
      {templateCopy.share}
    </Button>
  )
}

export function ExportControl({
  flow,
  deck,
  live,
  start,
  onMakeTemplate,
}: {
  readonly flow: ExportFlow
  readonly deck: string
  readonly live: boolean
  readonly start: { readonly share?: ShareState }
  readonly onMakeTemplate?: ((options: { keepImages: boolean }) => void) | undefined
}) {
  const button = useRef<HTMLButtonElement>(null)
  const { target, open, tab, choice, printing, progress } = flow.control
  const view = useViewWhile(target.live, open)
  const shared = useShare(deck, view.rev, live, start)
  return (
    <>
      <ShareButton
        ref={button}
        onClick={() => {
          shared.reload()
          flow.control.openDialog("share")
        }}
      />
      <ShareDialog
        deckName={target.name}
        view={view}
        {...(target.slides[0] === undefined ? {} : { firstSlide: target.slides[0] })}
        tab={tab}
        onTab={flow.control.setTab}
        share={shared.share}
        failed={shared.failed}
        onRetry={shared.reload}
        actions={shared.actions}
        open={open}
        choice={choice}
        count={target.slides.length}
        skipped={target.skipped}
        exporting={open && tab === "export" && printing !== null}
        {...(progress === null ? {} : { progress })}
        finalFocus={button}
        onChoice={flow.control.setChoice}
        onExport={flow.control.print}
        {...(onMakeTemplate === undefined ? {} : { onMakeTemplate })}
        onClose={flow.control.close}
      />
      {printing === null || printing.format === "png" || printing.loading === true ? null : (
        <PrintSheet
          key={printing.run}
          view={printing.view}
          slides={printing.slides}
          format={printing.format}
          name={target.name}
          assetUrl={target.assetUrl}
          onReady={() => flow.control.ready(printing.run)}
          onPrinted={(fellBack) => flow.control.printed(printing.run, fellBack)}
          onFailed={(reason) => flow.control.fail(printing.run, reason)}
        />
      )}
    </>
  )
}
