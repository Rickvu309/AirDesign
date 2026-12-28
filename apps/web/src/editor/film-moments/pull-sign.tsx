import type { ShotTimes } from "@airdesign/film/layers"
import { filmMomentsCopy as copy } from "@/copy/film-moments-copy"
import { cn } from "@/lib/class-names"
import { longOf, type Moment } from "./happenings"
import type { HeldMoment, Stands } from "./moment-pull"
import type { LineAt } from "./shot-line"

const pressed = 6

export function PullSign({
  held: { kind, value, past },
  times,
  moment,
  now,
  at: { start, bpm, beatWidth, total },
  top,
}: {
  readonly held: HeldMoment
  readonly times: ShotTimes
  readonly moment: Moment
  readonly now: Stands
  readonly at: LineAt
  readonly top: number
}) {
  const inSeconds = (beats: number) => (beats * 60) / bpm
  const isPast = Math.abs(past) * beatWidth > pressed
  const stop = isPast ? copy.stops[times.pulled(moment).roomOf(kind).stops[past < 0 ? 0 : 1]] : undefined
  const words = stop ?? (kind === "by" ? copy.moved(inSeconds(value)) : copy.takes(inSeconds(now.end - now.start)))
  if (words === undefined) return null
  const wide = longOf(words) + 12
  const wanted = kind === "by" ? now.start * beatWidth : now.end * beatWidth - wide / 2
  const left = Math.min((total - start) * beatWidth - wide, Math.max(-start * beatWidth, wanted))
  return (
    <span
      role="status"
      className={cn(
        "pointer-events-none absolute z-30 rounded-[var(--shape-segment)] px-2 py-1.5 text-center text-[length:var(--type-badge)] leading-none font-medium whitespace-nowrap tabular-nums",
        stop === undefined
          ? "bg-foreground text-white"
          : "bg-white text-foreground shadow-[0_0_0_1px_var(--line),0_8px_20px_var(--black-20)]",
      )}
      style={{ left, top, minWidth: wide }}
    >
      {words}
    </span>
  )
}
