import type { Run, RunRow, RunRowState } from "@airdesign/catalog"
import { useCallback, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react"
import { airaCopy, airaFileCopy } from "@/copy/aira-copy"
import { checkedCount } from "@/aira/aira-run"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"
import { pictureWidth } from "@/editing/picture-width"
import { MessageResponse } from "@/components/ai-elements/message"
import { useOpenProduct } from "@/lib/open-product"
import "./aira-run-views.css"

type PageSize = { readonly w: number; readonly h: number }

export type RunSlides = {
  readonly size: () => PageSize
  readonly numberOf: (slide: string) => number | undefined
  readonly paint: (slide: string, width: number) => ReactNode
  readonly select: (slide: string) => void
  readonly changed: (runs: readonly string[]) => readonly string[]
  readonly subscribe?: (changed: () => void) => () => void
}

const unwatched = () => () => undefined

export function useWatched(subscribe: RunSlides["subscribe"], read: () => string): void {
  useSyncExternalStore(subscribe ?? unwatched, read, read)
}

function useSlideSize(slides: RunSlides | undefined): PageSize | undefined {
  const size = slides?.size()
  useWatched(slides?.subscribe, () => {
    const now = slides?.size()
    return now === undefined ? "" : `${String(now.w)}x${String(now.h)}`
  })
  return size
}

const planLimit = 6
const viewfinderCorners = ["top-left", "top-right", "bottom-left", "bottom-right"] as const
const rowThumbWidth = 42
const runCard = "min-w-0 rounded-[var(--shape-card)] border border-line bg-background px-3 py-2.5 text-xs"

function useLandsLive(on: boolean, fresh: boolean): boolean {
  const [armed, setArmed] = useState(fresh || !on)
  if (!on && !armed) setArmed(true)
  return on && armed
}

function activeRow(run: Run, live: boolean): string | undefined {
  if (!live) return undefined
  return (run.rows.find(({ state }) => state === "checking") ?? run.rows.find(({ state }) => state === "planned"))?.key
}

function RowMark({ state, looked }: { readonly state: RunRowState; readonly looked: boolean }) {
  const mark =
    state === "done" && looked ? (
      <span aria-hidden="true" className="aira-stamp" data-aira-stamp>
        {airaCopy.stamp}
      </span>
    ) : state === "done" ? (
      <EditorIcon name="check" size={13} tone="quiet" />
    ) : state === "left" ? (
      <EditorIcon name="minus" size={13} tone="quiet" />
    ) : null
  return (
    <span className="flex size-5.5 items-center justify-center" title={airaCopy.rowState[state]}>
      {mark}
      <span className="sr-only">{airaCopy.rowState[state]}</span>
    </span>
  )
}

function PlanRow({
  row,
  number,
  slides,
  size,
  building,
  live,
  fresh,
  enter,
}: {
  readonly row: RunRow
  readonly number: number
  readonly slides: RunSlides | undefined
  readonly size: PageSize | undefined
  readonly building: boolean
  readonly live: boolean
  readonly fresh: boolean
  readonly enter: number | undefined
}) {
  const product = useOpenProduct()
  const { slide, state, looked, title } = row
  const stamped = state === "done" && looked
  const flashes = useLandsLive(looked, fresh)
  const lands = useLandsLive(stamped, fresh)
  const shown = slide === undefined ? undefined : slides?.numberOf(slide)
  const picture = size === undefined ? rowThumbWidth : pictureWidth(rowThumbWidth, size)
  return (
    <li
      data-plan-state={state}
      aria-current={building ? "step" : undefined}
      data-plan-building={building ? "" : undefined}
      data-stamp-landed={lands ? "" : undefined}
      className="aira-plan-row relative grid min-h-8 grid-cols-[44px_minmax(0,1fr)_22px] items-center gap-2.5"
      data-row-enter={enter === undefined ? undefined : ""}
      style={enter === undefined ? undefined : ({ "--row-index": enter } as CSSProperties)}
    >
      <span
        className="aira-plan-thumb relative flex justify-self-center"
        style={
          size === undefined || picture === rowThumbWidth
            ? undefined
            : { width: picture + 2, height: Math.round((picture * size.h) / size.w) + 2 }
        }
      >
        {slide === undefined || shown === undefined || slides === undefined ? (
          <span aria-hidden="true" className="aira-plan-empty" />
        ) : (
          <Button
            type="button"
            variant="slide-preview"
            size="bare"
            aria-label={airaFileCopy[product].openRunSlide(shown)}
            data-aira-slide={slide}
            onClick={() => slides.select(slide)}
          >
            <div aria-hidden="true" className="pointer-events-none relative">
              {slides.paint(slide, picture)}
              {flashes ? <span className="aira-look-flash absolute inset-0 bg-white" data-aira-look /> : null}
            </div>
          </Button>
        )}
        {live && state === "checking" && !looked ? (
          <span aria-hidden="true" className="aira-viewfinder" data-aira-viewfinder>
            {viewfinderCorners.map((corner) => (
              <span key={corner} className="aira-corner" data-aira-corner={corner} />
            ))}
          </span>
        ) : null}
      </span>
      <span
        className={cn(
          "truncate text-[length:var(--type-dense)] text-muted-foreground",
          state === "done" && "text-foreground",
        )}
        title={title}
      >
        {`${String(number)}. ${title}`}
      </span>
      <RowMark state={state} looked={looked} />
    </li>
  )
}

function PlanRows({
  run,
  rows,
  start,
  slides,
  size,
  live,
  entering,
  lookedAtOpen,
}: {
  readonly run: Run
  readonly rows: readonly RunRow[]
  readonly start: number
  readonly slides: RunSlides | undefined
  readonly size: PageSize | undefined
  readonly live: boolean
  readonly entering: boolean
  readonly lookedAtOpen: ReadonlySet<string>
}) {
  const building = activeRow(run, live)
  return (
    <ol className="flex flex-col gap-1.5">
      {rows.map((row, index) => (
        <PlanRow
          key={row.key}
          row={row}
          number={start + index}
          slides={slides}
          size={size}
          building={row.key === building}
          live={live}
          fresh={!lookedAtOpen.has(row.key)}
          enter={entering ? index : undefined}
        />
      ))}
    </ol>
  )
}

export function AiraPlan({
  run,
  slides,
  live = false,
  onExpand,
}: {
  readonly run: Run
  readonly slides?: RunSlides | undefined
  readonly live?: boolean
  readonly onExpand: (() => void) | undefined
}) {
  const product = useOpenProduct()
  const [expanded, setExpanded] = useState(false)
  const [entering] = useState(live)
  const [lookedAtOpen] = useState(() => new Set(run.rows.flatMap(({ key, looked }) => (looked ? [key] : []))))
  const size = useSlideSize(slides)
  const rows = { run, slides, size, live, lookedAtOpen }
  return (
    <section aria-label={airaCopy.plan} className={cn(runCard, "flex flex-col gap-1.5 p-2.5")} data-aira-plan-rows>
      <header className="mb-0.5 flex min-w-0 items-baseline gap-2">
        <h3 className="shrink-0 text-[length:var(--type-dense)] font-semibold text-foreground">
          {airaFileCopy[product].planTitle(run.rows.length)}
        </h3>
        <p className="truncate text-muted-foreground">{airaCopy.planBrief(run.brief.audience, run.brief.style)}</p>
      </header>
      <PlanRows {...rows} rows={run.rows.slice(0, planLimit)} start={1} entering={entering} />
      {run.rows.length <= planLimit ? null : (
        <Button
          type="button"
          variant="ghost-line"
          size="xs"
          aria-expanded={expanded}
          className="self-start"
          onClick={() => {
            if (!expanded) onExpand?.()
            setExpanded(!expanded)
          }}
        >
          {expanded ? airaCopy.showFewerRows : airaCopy.showAllRows(run.rows.length)}
          <EditorIcon name={expanded ? "chevu" : "chev"} size={12} />
        </Button>
      )}
      {expanded && <PlanRows {...rows} rows={run.rows.slice(planLimit)} start={planLimit + 1} entering={false} />}
    </section>
  )
}

const dealDelays = [0, 60, 110, 150, 200, 230]
const dealColumns = 3
const dealGap = 8

function dealFrom(at: number, count: number): CSSProperties {
  const rows = Math.ceil(count / dealColumns)
  const column = at % dealColumns
  const row = Math.floor(at / dealColumns)
  const tilt = Math.max(-21, Math.min(21, (at - (count - 1) / 2) * 7))
  return {
    "--deal-x": `calc(${String(1 - column)} * (100% + ${String(dealGap)}px))`,
    "--deal-y": `calc(${String(rows - row - 0.5)} * (100% + ${String(dealGap)}px) + ${String(30 - dealGap / 2)}px)`,
    "--deal-tilt": `${String(tilt)}deg`,
    "--deal-delay": `${String(dealDelays[at] ?? Math.min(400, 230 + (at - 5) * 25))}ms`,
  } as CSSProperties
}

function useCardWidth() {
  const [width, setWidth] = useState<number>()
  const grid = useCallback((element: HTMLDivElement | null) => {
    if (element === null) return
    const measure = () => {
      const room = element.clientWidth - dealGap * (dealColumns - 1)
      setWidth(room > 0 ? Math.floor(room / dealColumns) - 2 : undefined)
    }
    measure()
    const watcher = new ResizeObserver(measure)
    watcher.observe(element)
    return () => watcher.disconnect()
  }, [])
  return { grid, cardWidth: width }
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
  const product = useOpenProduct()
  const { grid, cardWidth } = useCardWidth()
  const size = useSlideSize(slides)
  useWatched(slides?.subscribe, () => slides?.changed(changed).join(" ") ?? "")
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
  const picture = cardWidth === undefined || size === undefined ? cardWidth : pictureWidth(cardWidth, size)
  return (
    <>
      <div ref={grid} className="aira-deal grid grid-cols-3 gap-2" data-aira-dealt-slides>
        {dealt.map(({ slide, number }, at) => (
          <span key={slide} className="aira-deal-card flex" style={dealFrom(at, dealt.length)}>
            <span className={cn("relative flex", picture === cardWidth ? "flex-1" : "mx-auto")}>
              <Button
                type="button"
                variant="slide-preview"
                size="bare"
                aria-label={airaFileCopy[product].openRunSlide(number)}
                data-aira-slide={slide}
                onClick={() => slides.select(slide)}
              >
                <div aria-hidden="true" className="pointer-events-none">
                  {picture === undefined ? null : slides.paint(slide, picture)}
                </div>
              </Button>
              <span aria-hidden="true" className="aira-deal-number">
                {number}
              </span>
            </span>
          </span>
        ))}
      </div>
      <ul className="flex flex-col gap-1 text-[length:var(--type-dense)] leading-4.5 text-muted-foreground">
        {dealt.map(({ slide, number }, at) => (
          <li
            key={slide}
            className="aira-deal-line min-w-0 [overflow-wrap:anywhere]"
            style={{ "--deal-line": `${String(420 + at * 50)}ms` } as CSSProperties}
          >
            {`${String(number)}. ${titles.get(slide) ?? airaFileCopy[product].targetSlide(number)}`}
          </li>
        ))}
      </ul>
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
  const product = useOpenProduct()
  const unfinished = run.rows.filter(({ state }) => state !== "done")
  const verdict =
    checkedCount(run) === 0 && run.rows.some(({ attempts }) => attempts > 0)
      ? airaFileCopy[product].noChecksPassed(run.rows.length)
      : airaFileCopy[product].runVerdict(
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
          {unfinished.map(({ key, title, reason, problems, attempts }) => (
            <li key={key} className="flex min-w-0 items-start gap-1.5 [overflow-wrap:anywhere]">
              <EditorIcon name="minus" size={13} className="mt-0.5 shrink-0" tone="quiet" />
              <div className="min-w-0">
                <p>{title}</p>
                <p className="text-muted-foreground">
                  {reason !== undefined
                    ? airaCopy.rowLeftReason(reason)
                    : problems !== undefined && problems.length > 0
                      ? airaFileCopy[product].slideProblems(problems.length)
                      : attempts > 0
                        ? airaFileCopy[product].checkFailed
                        : stopped
                          ? airaFileCopy[product].stoppedBeforeCheck
                          : airaFileCopy[product].uncheckedSlide}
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
