import type { Run, RunRow, RunRowState } from "@airdesign/catalog"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { airaCopy } from "@/copy/aira-copy"
import { checkedCount } from "@/aira/aira-run"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"

export type RunSlides = {
  readonly numberOf: (slide: string) => number | undefined
  readonly paint: (slide: string, width: number) => ReactNode
  readonly select: (slide: string) => void
  readonly changed: (runs: readonly string[]) => readonly string[]
}

const outlineLimit = 6
const thumbWidth = 60
const marks = { planned: null, checking: "search", done: "check", left: "minus" } as const
const runCard = "min-w-0 rounded-[var(--shape-card)] border border-line bg-background px-3 py-2.5 text-xs"

function OutlineRows({ rows, start }: { readonly rows: readonly RunRow[]; readonly start: number }) {
  return (
    <ol start={start} className="flex flex-col">
      {rows.map(({ key, title, state }, index) => {
        const mark = marks[state]
        return (
          <li
            key={key}
            data-plan-state={state}
            className={cn(
              "flex items-start gap-2 rounded-[var(--shape-control)] px-1 py-1 leading-4.5",
              state === "checking" && "bg-line/60",
            )}
          >
            <span aria-hidden="true" className="w-4 shrink-0 text-right text-muted-foreground tabular-nums">
              {start + index}
            </span>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{title}</span>
            <span
              className={cn(
                "flex h-4.5 w-4 shrink-0 items-center justify-center text-muted-foreground",
                state === "checking" && "text-foreground",
              )}
              title={airaCopy.rowState[state]}
            >
              {mark === null ? (
                <span aria-hidden="true" className="size-1.5 rounded-full border border-current" />
              ) : (
                <EditorIcon name={mark} size={13} />
              )}
              <span className="sr-only">{airaCopy.rowState[state]}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export function AiraOutline({ run, onExpand }: { readonly run: Run; readonly onExpand: (() => void) | undefined }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <section aria-label={airaCopy.outline} className={runCard} data-aira-outline>
      <header className="mb-2 border-b border-line pb-2">
        <p className="font-semibold text-foreground">{airaCopy.outline}</p>
        <p className="mt-0.5 text-muted-foreground [overflow-wrap:anywhere]">
          {airaCopy.outlineBrief(run.brief.audience, run.brief.style)}
        </p>
      </header>
      <OutlineRows rows={run.rows.slice(0, outlineLimit)} start={1} />
      {run.rows.length <= outlineLimit ? null : (
        <Button
          type="button"
          variant="ghost-line"
          size="xs"
          aria-expanded={expanded}
          className="mt-1"
          onClick={() => {
            if (!expanded) onExpand?.()
            setExpanded(!expanded)
          }}
        >
          {expanded ? airaCopy.showFewerRows : airaCopy.showAllRows(run.rows.length)}
          <EditorIcon name={expanded ? "chevu" : "chev"} size={12} />
        </Button>
      )}
      {expanded && <OutlineRows rows={run.rows.slice(outlineLimit)} start={outlineLimit + 1} />}
    </section>
  )
}

export type RunThumb = {
  readonly slide: string
  readonly state?: RunRowState
}

export function RunThumbnails({
  items,
  slides,
  current,
}: {
  readonly items: readonly RunThumb[]
  readonly slides: RunSlides | undefined
  readonly current?: string | undefined
}) {
  const strip = useRef<HTMLDivElement>(null)
  const active = useRef<HTMLButtonElement>(null)
  const activeVisible = current !== undefined && slides?.numberOf(current) !== undefined
  useEffect(() => {
    const row = strip.current
    const button = active.current
    if (row === null || button === null || row.contains(document.activeElement)) return
    const room = row.getBoundingClientRect()
    const thumb = button.getBoundingClientRect()
    if (thumb.right > room.right) row.scrollLeft += thumb.right - room.right + 4
    if (thumb.left < room.left) row.scrollLeft -= room.left - thumb.left + 4
  }, [current, activeVisible])

  if (slides === undefined) return null
  const available = items.flatMap((item) => {
    const number = slides.numberOf(item.slide)
    return number === undefined ? [] : [{ ...item, number }]
  })
  if (available.length === 0) return null
  return (
    <div ref={strip} className="-mx-1 flex min-w-0 gap-1.5 overflow-x-auto overscroll-x-contain p-1">
      {available.map(({ slide, number, state }) => (
        <Button
          key={slide}
          ref={slide === current ? active : undefined}
          type="button"
          variant="slide-preview"
          size="bare"
          aria-current={slide === current ? "step" : undefined}
          aria-label={airaCopy.openRunSlide(number)}
          aria-description={state === undefined ? undefined : airaCopy.rowState[state]}
          title={state === undefined ? airaCopy.openRunSlide(number) : airaCopy.rowState[state]}
          data-aira-slide={slide}
          data-slide-state={state}
          onClick={() => slides.select(slide)}
        >
          <div aria-hidden="true" className="pointer-events-none">
            {slides.paint(slide, thumbWidth)}
          </div>
        </Button>
      ))}
    </div>
  )
}

export function AiraRunSummary({
  run,
  stopped,
  slides,
  changed,
  children,
}: {
  readonly run: Run
  readonly stopped: boolean
  readonly slides: RunSlides | undefined
  readonly changed: readonly string[]
  readonly children: ReactNode
}) {
  const unfinished = run.rows.filter(({ state }) => state !== "done")
  return (
    <section className={cn(runCard, "flex flex-col gap-2")} aria-label={airaCopy.runSummary} data-aira-summary>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="font-semibold">{airaCopy.slidesChecked(checkedCount(run))}</span>
        {unfinished.length === 0 ? null : (
          <span className="text-muted-foreground">{airaCopy.slidesUnfinished(unfinished.length)}</span>
        )}
      </div>
      {unfinished.length === 0 ? null : (
        <ul className="flex flex-col gap-1.5 border-t border-line pt-2 leading-4.5">
          {unfinished.map(({ key, title, reason }) => (
            <li key={key} className="flex min-w-0 items-start gap-1.5 [overflow-wrap:anywhere]">
              <EditorIcon name="minus" size={13} className="mt-0.5 shrink-0" tone="quiet" />
              <div className="min-w-0">
                <p>{title}</p>
                <p className="text-muted-foreground">
                  {reason === undefined
                    ? stopped
                      ? airaCopy.stoppedBeforeCheck
                      : airaCopy.uncheckedSlide
                    : airaCopy.rowLeftReason(reason)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <RunThumbnails items={slides?.changed(changed).map((slide) => ({ slide })) ?? []} slides={slides} />
      {children}
    </section>
  )
}
