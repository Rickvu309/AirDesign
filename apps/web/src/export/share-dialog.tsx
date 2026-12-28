import type * as doom from "@airdesign/doom"
import { ArrowLeft, X } from "lucide-react"
import { useRef, useState, type ReactNode, type RefObject } from "react"
import { Dialog, DialogClose, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { exportCopy } from "@/copy/export-copy"
import { templateCopy } from "@/copy/template-copy"
import type { ExportChoice } from "@/export/export-choice"
import { ExportForm } from "@/export/export-form"
import { MakeTemplateStep } from "@/export/make-template-step"
import { ShareBody } from "@/export/share-body"
import type { ExportProgress } from "@/export/slide-pngs"
import { Button } from "@/components/ui/button"
import { quietShareActions, type ShareActions, type ShareState, type ShareTab } from "@/export/share-state"

function ShareLoading({ failed, onRetry }: { readonly failed: boolean; readonly onRetry: () => void }) {
  if (failed)
    return (
      <div className="flex flex-col items-start gap-3 px-5 py-5" role="alert" data-share-unread>
        <p className="text-[length:var(--type-dense)] text-danger-text">{templateCopy.shareUnread}</p>
        <Button variant="outline-field" size="dialog-press" onClick={onRetry}>
          {templateCopy.retry}
        </Button>
      </div>
    )
  return (
    <div className="flex flex-col gap-3 px-5 py-5" aria-busy="true">
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-7 w-2/3" />
      <Skeleton className="h-10 w-full" />
    </div>
  )
}

export function ShareDialog({
  deckName,
  view,
  firstSlide,
  tab = "share",
  onTab = () => undefined,
  share,
  failed = false,
  onRetry = () => undefined,
  actions = quietShareActions,
  choice,
  count = 0,
  skipped = [],
  open = true,
  exporting = false,
  progress,
  onChoice = () => undefined,
  onExport = () => undefined,
  onMakeTemplate,
  onClose = () => undefined,
  finalFocus,
  more,
}: {
  deckName: string
  view?: doom.Doom
  firstSlide?: doom.NodeId
  tab?: ShareTab
  onTab?: (next: ShareTab) => void
  share: ShareState | null
  failed?: boolean
  onRetry?: () => void
  actions?: ShareActions
  choice?: ExportChoice
  count?: number
  skipped?: readonly boolean[]
  open?: boolean
  exporting?: boolean
  progress?: ExportProgress
  onChoice?: (choice: ExportChoice) => void
  onExport?: () => void
  onMakeTemplate?: (options: { keepImages: boolean }) => void
  onClose?: () => void
  finalFocus?: RefObject<HTMLElement | null> | (() => HTMLElement | false | null)
  more?: ReactNode
}) {
  const primaryButton = useRef<HTMLButtonElement>(null)

  const [makingStep, setMakingStep] = useState(share?.makingTemplate === true)

  const canMakeTemplate = onMakeTemplate !== undefined && share?.manage === true && share.mode === "deck"
  const making = makingStep && canMakeTemplate && tab === "share"

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogPortal>
        <DialogOverlay variant="sheet" />
        <DialogPopup
          initialFocus={primaryButton}
          {...(finalFocus === undefined ? {} : { finalFocus })}
          data-share-dialog={tab}
          data-export-dialog={tab === "export" ? (exporting ? "exporting" : "choosing") : undefined}
          aria-busy={exporting}
          variant="sheet"
          {...(more === undefined
            ? {}
            : { className: "flex max-h-[calc(100dvh-1.5rem)] flex-col [--share-room:none]" })}
        >
          <div className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-line pr-3 pl-5">
            {making ? (
              <Button variant="muted" size="back" className="-ml-2" onClick={() => setMakingStep(false)}>
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                <span>{templateCopy.backToShare}</span>
              </Button>
            ) : choice === undefined ? (
              <span aria-hidden="true" className="text-[length:var(--type-dense)] font-semibold text-foreground">
                {templateCopy.share}
              </span>
            ) : (
              <div role="tablist" aria-label={templateCopy.share} className="flex h-full items-stretch gap-5">
                {(["share", "export"] as const).map((item) => {
                  const active = tab === item
                  return (
                    <Button
                      key={item}
                      variant="tab"
                      size="tab"
                      role="tab"
                      aria-selected={active}
                      data-share-tab={item}
                      onClick={() => onTab(item)}
                    >
                      {item === "share" ? templateCopy.shareTab : templateCopy.exportTab}
                      {active ? (
                        <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-foreground" />
                      ) : null}
                    </Button>
                  )
                })}
              </div>
            )}

            <DialogTitle className="sr-only">
              {deckName.trim() === "" ? templateCopy.share : templateCopy.shareDeckTitle(deckName)}
            </DialogTitle>

            <div className="flex items-center gap-1">
              <DialogClose render={<Button variant="dismiss" size="icon" />} aria-label={exportCopy.close}>
                <X className="size-4" aria-hidden="true" />
              </DialogClose>
            </div>
          </div>

          <div className={more === undefined ? "contents" : "min-h-0 overflow-y-auto overscroll-contain"}>
            {share === null || making || tab === "export" ? more : null}
            {tab === "export" && choice !== undefined ? (
              <ExportForm
                choice={choice}
                count={count}
                skipped={skipped}
                exporting={exporting}
                {...(progress === undefined ? {} : { progress })}
                primaryButton={primaryButton}
                onChoice={onChoice}
                onExport={onExport}
                onClose={onClose}
              />
            ) : making && onMakeTemplate !== undefined ? (
              <MakeTemplateStep
                primaryButton={primaryButton}
                onBack={() => setMakingStep(false)}
                onMakeTemplate={onMakeTemplate}
              />
            ) : share === null ? (
              <ShareLoading failed={failed} onRetry={onRetry} />
            ) : (
              <ShareBody
                key={share.key}
                share={share}
                actions={actions}
                {...(view === undefined ? {} : { view })}
                {...(firstSlide === undefined ? {} : { firstSlide })}
                primaryButton={primaryButton}
                canMakeTemplate={canMakeTemplate}
                onMakingStep={() => setMakingStep(true)}
                onClose={onClose}
                first={more}
              />
            )}
          </div>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  )
}
