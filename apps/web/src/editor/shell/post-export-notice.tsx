import * as doom from "@airdesign/doom"
import { DoomSlide } from "@airdesign/render"
import { ArrowRight, Check, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { templateCopy } from "@/copy/template-copy"
import { fitWidth } from "@/editing/canvas-zoom"

export type ExportNudge = {
  readonly headline: string
  readonly action: string
  readonly busyAction: string
  readonly busy: boolean
  readonly onAct: () => void
}

export function PostExportNotice({
  view,
  slides,
  nudge,
  onDismiss,
}: {
  readonly view: doom.Doom
  readonly slides: readonly doom.NodeId[]
  readonly nudge: ExportNudge
  readonly onDismiss: () => void
}) {
  const frontSlide = slides[0]
  const secondSlide = slides[1]
  const thirdSlide = slides[2]
  const { size } = doom.deckOf(view)
  const cardWidth = (width: number) =>
    size.h < size.w ? width : fitWidth({ width, height: (width * 9) / 16 }, { width: size.w, height: size.h })
  const backWidth = cardWidth(128)
  const frontWidth = cardWidth(140)

  return (
    <aside
      role="status"
      aria-label={nudge.headline}
      data-post-export-nudge
      className="group/nudge pointer-events-auto absolute right-4 bottom-4 z-30 @max-[57.5rem]:bottom-18 flex w-64 max-w-[calc(100%-2rem)] flex-col rounded-2xl border border-transparent bg-white p-1.5 shadow-[var(--shadow-notice)]"
    >
      <div className="relative flex h-34 items-center justify-center overflow-hidden rounded-[var(--shape-card)] bg-gradient-to-b from-canvas via-canvas to-line/70">
        <span className="absolute top-2 left-2 z-20 inline-flex items-center gap-1 rounded-full bg-white/92 ps-1.5 pe-2 py-0.5 text-[length:var(--type-badge)] leading-4 font-medium text-positive-text shadow-[var(--shadow-notice-chip)] backdrop-blur-xs">
          <Check className="size-3 shrink-0" aria-hidden="true" />
          <span>{templateCopy.exportedShort}</span>
        </span>
        <Button
          type="button"
          variant="notice-dismiss"
          size="bare"
          aria-label={templateCopy.dismiss}
          onClick={onDismiss}
          className="absolute top-2 right-2 z-20 size-6"
        >
          <X className="size-3.5" aria-hidden="true" />
        </Button>

        {frontSlide === undefined ? null : (
          <div aria-hidden="true" className="relative mt-4 flex items-center justify-center">
            {thirdSlide === undefined ? null : (
              <div
                className="absolute -translate-x-[31.25%] -translate-y-1.5 -rotate-9 scale-[0.82] overflow-hidden rounded-[var(--shape-control)] bg-white shadow-[var(--shadow-notice-slide)] outline-1 -outline-offset-1 outline-black/10 transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] group-hover/nudge:-translate-x-[40.625%] group-hover/nudge:-translate-y-2.5 group-hover/nudge:-rotate-12 motion-reduce:transition-none"
                style={{ width: backWidth }}
              >
                <DoomSlide doom={view} slide={thirdSlide} width={backWidth} />
              </div>
            )}
            {secondSlide === undefined ? null : (
              <div
                className="absolute translate-x-[31.25%] -translate-y-1.5 rotate-9 scale-[0.82] overflow-hidden rounded-[var(--shape-control)] bg-white shadow-[var(--shadow-notice-slide)] outline-1 -outline-offset-1 outline-black/10 transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] group-hover/nudge:translate-x-[40.625%] group-hover/nudge:-translate-y-2.5 group-hover/nudge:rotate-12 motion-reduce:transition-none"
                style={{ width: backWidth }}
              >
                <DoomSlide doom={view} slide={secondSlide} width={backWidth} />
              </div>
            )}
            <div
              className="relative z-10 translate-y-2 overflow-hidden rounded-[var(--shape-control)] bg-white shadow-[var(--shadow-notice-front)] outline-1 -outline-offset-1 outline-black/12 transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] group-hover/nudge:translate-y-1 group-hover/nudge:scale-[1.03] motion-reduce:transition-none"
              style={{ width: frontWidth }}
            >
              <DoomSlide doom={view} slide={frontSlide} width={frontWidth} />
            </div>
          </div>
        )}
      </div>

      <div className="px-1.5 pt-2.5 pb-1">
        <p className="text-[length:var(--type-dense)] leading-4.5 font-medium text-foreground">{nudge.headline}</p>
        <Button
          type="button"
          variant="signature"
          size="notice-cta"
          className="mt-2 w-full"
          disabled={nudge.busy}
          onClick={nudge.onAct}
        >
          <span>{nudge.busy ? nudge.busyAction : nudge.action}</span>
          <ArrowRight
            className="size-3.5 transition-transform duration-150 ease-out group-hover/button:translate-x-0.5 motion-reduce:transform-none"
            aria-hidden="true"
          />
        </Button>
      </div>
    </aside>
  )
}
