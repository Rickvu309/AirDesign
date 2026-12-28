import type { NodeId } from "@airdesign/doom"
import type { ShotTimes } from "@airdesign/film/layers"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import { filmMomentsCopy as copy } from "@/copy/film-moments-copy"
import { cn } from "@/lib/class-names"
import type { Watched } from "@/lib/watched"
import { happeningAt, type Moment, namesIn, type Row, rowsOf } from "./happenings"
import { type HeldMoment, type PullKind, seenAt, snapsOf, type Stands } from "./moment-pull"
import { PullSign } from "./pull-sign"
import type { Moments } from "./use-moments"
import { usePull } from "./use-pull"

const [firstRow, nextRow, signTop] = [28, 23, 36]
export const lineRoom = (all: readonly (ShotTimes | undefined)[], pixels: number, isLow: boolean) =>
  firstRow +
  (!isLow && all.some((times) => times !== undefined && rowsOf(times.moments, pixels).some(({ row }) => row === 1))
    ? nextRow
    : 0)

export type LineAt = {
  readonly start: number
  readonly bpm: number
  readonly beatWidth: number
  readonly total: number
}
type Pulls = Pick<Moments, "held" | "onHold" | "onMoved"> & { readonly onSee: (beat: number) => void }

type Playhead = { readonly frame: Watched<number>; readonly beat: () => number }
const still = () => () => undefined

type Under = { readonly hand: boolean; readonly keys: boolean; readonly stays: 0 | 1 }

type Drawn = {
  readonly top: number
  readonly isAlone: boolean
  readonly isByKeys: boolean
  readonly beside: number
  readonly from: number
  readonly to: number
  readonly name: number | undefined
  readonly now: Stands
  readonly isHeld: boolean
  readonly isPale: boolean
}

function MomentLine({
  row: { index, words, long, moment },
  rows,
  drawn: { top, isAlone, isByKeys, beside, from, to, name, now, isHeld, isPale },
  selected,
  slows,
  times,
  slide,
  at: { start, bpm, beatWidth },
  pulls,
  onGo,
}: {
  readonly row: Row
  readonly rows: readonly Row[]
  readonly drawn: Drawn
  readonly selected: boolean
  readonly slows: boolean
  readonly times: ShotTimes
  readonly slide: NodeId
  readonly at: LineAt
  readonly pulls: Pulls | null
  readonly onGo: () => void
}) {
  const around = { rows: rows.filter((each) => each.index !== index), from: start, pixels: beatWidth }
  const pullOf = (kind: PullKind) => ({
    given: times,
    kind,
    pixels: beatWidth,
    limit: () => times.pulled(moment).roomOf(kind),
    snapped: snapsOf(moment, kind, around),
    onDraft: (value: number, past: number) => {
      pulls?.onHold({ slide, index, kind, value, past })
      const { lines } = times.pulled(moment).shift(kind, value, [moment])
      pulls?.onSee(seenAt(moment, kind, lines[0]!, value))
    },
    onDrop: (value: number | null) => {
      if (value !== null) return pulls?.onMoved(slide, index, kind, value)
      pulls?.onHold(null)
      pulls?.onSee(moment.seen)
    },
  })
  const [moves, slower] = [usePull(pullOf("by")), usePull(pullOf("longer"))]
  const wide = Math.max(3, to - from)
  const lifted = isHeld && pulls?.held?.kind === "by"
  const onTouch = cn("opacity-0 group-hover/moment:opacity-100", isByKeys ? "focus-within:opacity-100" : "")
  const seen =
    name === undefined
      ? onTouch
      : selected
        ? ""
        : `${onTouch} group-hover/tile:opacity-100 group-focus-within/line:opacity-100`
  const takes = ((now.end - now.start) * 60) / bpm
  return (
    <div
      className={cn(
        "group/moment absolute inset-x-0 h-5.75",
        isHeld ? "z-20" : cn("hover:z-10", isByKeys ? "focus-within:z-10" : ""),
        isAlone && name !== undefined ? "z-1" : "",
      )}
      style={{ top, opacity: isPale ? 0.45 : 1, pointerEvents: "none" }}
      data-film-moment={words}
      {...(pulls === null ? {} : moves)}
    >
      {isHeld ? (
        <span
          aria-hidden="true"
          className="absolute top-1.5 h-0.75 opacity-45"
          style={{
            left: moment.line.start * beatWidth,
            width: (moment.line.end - moment.line.start) * beatWidth,
            background: "repeating-linear-gradient(90deg, var(--primary) 0 3px, transparent 3px 6px)",
          }}
        />
      ) : null}
      <span
        aria-hidden="true"
        className={cn("absolute top-0 h-3", pulls === null ? "" : "cursor-grab")}
        style={{ left: from, width: wide, pointerEvents: "auto" }}
      >
        <span
          className={cn(
            "absolute inset-x-0 rounded-full",
            selected || isHeld ? "bg-primary" : "bg-field-edge",
            isHeld ? "top-1.25 h-1.25" : "top-1.5 h-0.75 group-hover/moment:top-1.25 group-hover/moment:h-1.25",
          )}
        />
      </span>
      <span
        className={cn(
          "absolute top-2.25 -ml-1 flex h-4.5 rounded-[var(--shape-segment)]",
          pulls === null ? "" : "cursor-grab active:cursor-grabbing",
          isHeld ? "opacity-100" : seen,
          lifted
            ? "bg-white shadow-[0_0_0_1.5px_var(--primary),0_6px_14px_var(--black-20)]"
            : name === undefined || top < 0
              ? "bg-white shadow-[0_0_0_1px_var(--line)]"
              : "",
        )}
        style={{
          left: lifted ? from : (name ?? beside),
          pointerEvents: name === undefined && !isHeld && !isAlone ? "none" : "auto",
        }}
      >
        <Button
          type="button"
          variant={selected ? "quiet" : "muted"}
          size="moment"
          className="ml-0"
          style={{ maxWidth: long + 16 }}
          onClick={onGo}
        >
          <span className="truncate">{words}</span>
        </Button>
      </span>
      {pulls === null || !slows ? null : (
        <span
          role="slider"
          tabIndex={selected ? 0 : -1}
          aria-label={copy.time(words)}
          aria-valuenow={Number(takes.toFixed(2))}
          aria-valuetext={copy.takes(takes)}
          className={cn(
            "absolute -top-0.5 z-10 flex h-4.5 w-3.5 cursor-ew-resize items-center justify-center opacity-0 outline-none group-hover/moment:opacity-100 focus-visible:opacity-100 pointer-coarse:hidden",
            isHeld ? "opacity-100" : "",
          )}
          style={{ left: from + wide - 8, pointerEvents: "auto" }}
          {...slower}
        >
          <span className="h-3 w-1.5 rounded-full bg-white shadow-[0_0_0_1.5px_var(--primary)]" />
        </span>
      )}
    </div>
  )
}

export function ShotLine({
  slide,
  times,
  beats,
  at,
  selected,
  low,
  pulls,
  onGo,
}: {
  readonly slide: NodeId
  readonly times: ShotTimes
  readonly beats: number
  readonly at: LineAt
  readonly selected: boolean
  readonly low: Playhead | null
  readonly pulls: Pulls | null
  readonly onGo: (beat: number, layer: string | undefined) => void
}) {
  const { beatWidth } = at
  const clock = times.clockFor(beats)
  const placeOf = (beat: number) => clock(beat) * beatWidth
  const width = beats * beatWidth - 2
  const rows = rowsOf(times.moments, beatWidth)
  const held = pulls?.held?.slide === slide ? pulls.held : null
  const [under, setUnder] = useState<Under>({ hand: false, keys: false, stays: 0 })
  const isOpen = low !== null && (under.hand || under.keys || held !== null) && rows.some(({ row }) => row === 1)
  const happening = useSyncExternalStore(low?.frame.subscribe ?? still, () =>
    low === null ? undefined : happeningAt(rows, clock, low.beat()),
  )
  const rowOf = (index: number | undefined) => rows.find((row) => row.index === index)?.row ?? 0
  const reach = (by: Partial<Under>) =>
    setUnder((was) => ({ ...was, ...by, ...(was.hand || was.keys ? {} : { stays: rowOf(happening) }) }))
  const line = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = line.current
    const leave = () => setUnder((was) => ({ ...was, hand: false }))
    host?.addEventListener("pointerleave", leave)
    return () => host?.removeEventListener("pointerleave", leave)
  }, [])
  const stays = under.hand || under.keys ? under.stays : rowOf(held?.index)
  const strip = { from: -at.start * beatWidth, to: (at.total - at.start) * beatWidth }
  const besideOf = ({ long }: Row, { start }: Pick<Stands, "start">) => {
    const edge = Math.max(width, Math.min(long, strip.to))
    return Math.max(strip.from, Math.min(placeOf(start), edge - long))
  }
  const names =
    low === null
      ? namesIn(rows, width, placeOf)
      : new Map(rows.flatMap((row) => (row.index === happening ? [[row.index, besideOf(row, row.moment.line)]] : [])))
  const lineNow = ({ index, moment }: Row): Stands => held?.lines[index] ?? { ...moment.line, comes: false }
  const mine = held === null ? undefined : rows.find(({ index }) => index === held.index)
  const nameAt = ({ index, long, moment }: Row, { start }: Stands) => {
    const rest = names.get(index)
    const left = rest === undefined ? -Infinity : Math.min(width, rest + placeOf(start) - placeOf(moment.line.start))
    return { left, right: left + long }
  }
  const goes = held === null ? [] : rows.filter((row) => row.index === held.index || lineNow(row).comes)
  const isUnder = (row: Row) => {
    if (held === null || goes.includes(row)) return false
    const own = nameAt(row, lineNow(row))
    return goes.some((each) => {
      const other = nameAt(each, lineNow(each))
      return each.row === row.row && own.left < other.right && other.left < own.right
    })
  }
  const fits = pulls !== null && beats === times.beats
  return (
    <div
      className={cn("group/line absolute inset-x-0 top-full select-none", isOpen ? "z-20" : "")}
      style={{ height: lineRoom([times], beatWidth, low !== null) }}
      ref={line}
      data-film-line
      onPointerEnter={({ pointerType }) => {
        if (pointerType !== "touch") reach({ hand: true })
      }}
      onFocus={({ target }) => reach({ keys: target.matches(":focus-visible") })}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) reach({ keys: false })
      }}
    >
      {isOpen ? (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 rounded-b-md border-t border-line bg-white"
          style={{ top: -nextRow, height: nextRow }}
        />
      ) : null}
      {rows.length > 0
        ? null
        : times.stirs.map(({ start, end }) => (
            <span
              key={start}
              aria-hidden="true"
              className={cn("absolute top-1.5 h-0.75 rounded-full", selected ? "bg-primary" : "bg-field-edge")}
              style={{ left: placeOf(start), width: Math.min(width, placeOf(end)) - placeOf(start) }}
            />
          ))}
      {rows.map((row) => {
        const { index, moment } = row
        const now = lineNow(row)
        const from = placeOf(now.start)
        const next = rows.find((each) => each.row === row.row && each.moment.line.start > moment.line.start)
        const until = next === undefined ? width : placeOf(lineNow(next).start) - 2
        const drawn: Drawn = {
          top: low === null ? row.row * nextRow : isOpen && row.row !== stays ? -nextRow : 0,
          isAlone: low !== null,
          isByKeys: low === null || under.keys,
          beside: besideOf(row, now),
          from,
          to: until > from ? Math.min(placeOf(now.end), until) : placeOf(now.end),
          name: names.has(index) && !isUnder(row) ? nameAt(row, now).left : undefined,
          now,
          isHeld: index === held?.index,
          isPale: held !== null && index !== held.index && !now.comes,
        }
        return (
          <MomentLine
            key={`${moment.kind} ${JSON.stringify(moment.parts[0])}`}
            {...{ row, rows, drawn, selected, times, slide, at }}
            slows={fits && times.pulled(moment).slows}
            pulls={fits ? pulls : null}
            onGo={() => onGo(clock(moment.seen), moment.layer)}
          />
        )
      })}
      {held === null || mine === undefined ? null : (
        <PullSign
          held={held}
          times={times}
          moment={mine.moment}
          now={lineNow(mine)}
          at={at}
          top={isOpen ? -signTop - nextRow : -signTop}
        />
      )}
    </div>
  )
}
export type { HeldMoment, Moment }
