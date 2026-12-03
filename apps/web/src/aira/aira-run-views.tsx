import type { Run, RunRow, RunRowState } from "@airdesign/catalog"
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react"
import { airaCopy } from "@/copy/aira-copy"
import { checkedCount } from "@/aira/aira-run"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"
import { MessageResponse } from "@/components/ai-elements/message"
import "./aira-run-views.css"

export type LineEnd = { readonly slide?: number; readonly text?: string }

export type RunSlides = {
  readonly numberOf: (slide: string) => number | undefined
  readonly lineEnd?: (node: string) => LineEnd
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
  readonly looked?: boolean
}

function useLandsLive(on: boolean, fresh: boolean): boolean {
  const [armed, setArmed] = useState(fresh || !on)
  if (!on && !armed) setArmed(true)
  return on && armed
}

function RunThumbnail({
  slide,
  number,
  state,
  looked,
  slides,
  current,
  active,
  fresh,
}: RunThumb & {
  readonly fresh: boolean
  readonly number: number
  readonly slides: RunSlides
  readonly current: boolean
  readonly active: RefObject<HTMLButtonElement | null>
}) {
  const stamped = state === "done" && looked === true
  const flashes = useLandsLive(looked === true, fresh)
  const lands = useLandsLive(stamped, fresh)
  return (
    <span className="aira-run-thumb relative flex shrink-0" data-stamp-landed={lands ? "" : undefined}>
      <Button
        ref={current ? active : undefined}
        type="button"
        variant="slide-preview"
        size="bare"
        aria-current={current ? "step" : undefined}
        aria-label={airaCopy.openRunSlide(number)}
        aria-description={state === undefined ? undefined : airaCopy.rowState[state]}
        title={state === undefined ? airaCopy.openRunSlide(number) : airaCopy.rowState[state]}
        data-aira-slide={slide}
        data-slide-state={state}
        onClick={() => slides.select(slide)}
      >
        <div aria-hidden="true" className="pointer-events-none relative">
          {slides.paint(slide, thumbWidth)}
          {flashes ? <span className="aira-look-flash absolute inset-0 bg-white" data-aira-look /> : null}
        </div>
      </Button>
      {stamped ? (
        <span aria-hidden="true" className="aira-stamp" data-aira-stamp>
          {airaCopy.stamp}
        </span>
      ) : null}
    </span>
  )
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
  const [lookedAtOpen] = useState(() => new Set(items.flatMap(({ slide, looked }) => (looked === true ? [slide] : []))))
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
    <div ref={strip} className="-mx-1 flex min-w-0 gap-1.5 overflow-x-auto overscroll-x-contain p-1 pt-1.5 pr-2">
      {available.map((item) => (
        <RunThumbnail
          key={item.slide}
          {...item}
          slides={slides}
          current={item.slide === current}
          active={active}
          fresh={!lookedAtOpen.has(item.slide)}
        />
      ))}
    </div>
  )
}

const dealDelays = [0, 60, 110, 150, 200, 230]
const dealColumns = 3
const receiptThumbWidth = 96

function dealFrom(at: number, count: number): CSSProperties {
  const rows = Math.ceil(count / dealColumns)
  const column = at % dealColumns
  const row = Math.floor(at / dealColumns)
  const tilt = Math.max(-21, Math.min(21, (at - (count - 1) / 2) * 7))
  return {
    "--deal-x": `calc(${String(1 - column)} * (100% + 6px))`,
    "--deal-y": `calc(${String(rows - row)} * (100% + 6px))`,
    "--deal-tilt": `${String(tilt)}deg`,
    "--deal-delay": `${String(dealDelays[at] ?? Math.min(400, 230 + (at - 5) * 25))}ms`,
  } as CSSProperties
}

function ReceiptSlides({
  run,
  slides,
  changed,
}: {
  readonly run: Run
  readonly slides: RunSlides | undefined
  readonly changed: readonly string[]
}) {
  if (slides === undefined) return null
  const titles = new Map(run.rows.flatMap(({ slide, title }) => (slide === undefined ? [] : [[slide, title]])))
  const dealt = slides
    .changed(changed)
    .flatMap((slide) => {
      const number = slides.numberOf(slide)
      return number === undefined ? [] : [{ slide, number }]
    })
    .toSorted((one, other) => one.number - other.number)
  if (dealt.length === 0) return null
  return (
    <>
      <div className="aira-deal grid grid-cols-[repeat(auto-fill,96px)] gap-1.5" data-aira-dealt-slides>
        {dealt.map(({ slide, number }, at) => (
          <span key={slide} className="aira-deal-card flex" style={dealFrom(at, dealt.length)}>
            <Button
              type="button"
              variant="slide-preview"
              size="bare"
              aria-label={airaCopy.openRunSlide(number)}
              data-aira-slide={slide}
              onClick={() => slides.select(slide)}
            >
              <div aria-hidden="true" className="pointer-events-none">
                {slides.paint(slide, receiptThumbWidth)}
              </div>
            </Button>
          </span>
        ))}
      </div>
      <ol className="flex flex-col gap-1 leading-4.5 text-muted-foreground">
        {dealt.map(({ slide, number }, at) => (
          <li
            key={slide}
            className="aira-deal-line flex min-w-0 gap-1.5"
            style={{ "--deal-line": `${String(420 + at * 50)}ms` } as CSSProperties}
          >
            <span className="w-4 shrink-0 text-right tabular-nums">{number}</span>
            <span className="min-w-0 [overflow-wrap:anywhere] text-foreground">
              {titles.get(slide) ?? airaCopy.changedSlide(number)}
            </span>
          </li>
        ))}
      </ol>
    </>
  )
}

function FoldedReply({ text }: { readonly text: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-2" data-aira-folded-reply>
      <Button
        type="button"
        variant="ghost-line"
        size="xs"
        aria-expanded={open}
        className="self-start"
        onClick={() => setOpen(!open)}
      >
        {open ? airaCopy.hideReply : airaCopy.showReply}
        <EditorIcon name={open ? "chevu" : "chev"} size={12} />
      </Button>
      {open ? <MessageResponse>{text}</MessageResponse> : null}
    </div>
  )
}

export function AiraRunSummary({
  run,
  stopped,
  slides,
  changed,
  reply,
  dealt = false,
  children,
}: {
  readonly run: Run
  readonly stopped: boolean
  readonly slides: RunSlides | undefined
  readonly changed: readonly string[]
  readonly reply?: string | undefined
  readonly dealt?: boolean
  readonly children: ReactNode
}) {
  const unfinished = run.rows.filter(({ state }) => state !== "done")
  const verdict = airaCopy.runVerdict(
    checkedCount(run),
    run.rows.length,
    run.rows.filter(({ looked }) => looked).length,
  )
  return (
    <section
      className={cn(runCard, "flex flex-col gap-2.5")}
      aria-label={airaCopy.runSummary}
      data-aira-summary
      data-dealt={dealt ? "" : undefined}
    >
      <p className="text-[length:var(--type-dense)] font-semibold" data-aira-verdict>
        {verdict}
      </p>
      {unfinished.length === 0 ? null : (
        <ul className="flex flex-col gap-1.5 leading-4.5">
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
      <ReceiptSlides run={run} slides={slides} changed={changed} />
      {reply === undefined ? null : <FoldedReply text={reply} />}
      {children}
    </section>
  )
}
