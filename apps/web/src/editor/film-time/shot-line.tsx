import type { ShotTimes } from "@airdesign/film/layers"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/class-names"
import { happeningsIn } from "./happenings"

export const lineRoom = 28

export function ShotLine({
  times,
  beats,
  beatWidth,
  selected,
  onGo,
}: {
  readonly times: ShotTimes
  readonly beats: number
  readonly beatWidth: number
  readonly selected: boolean
  readonly onGo: (beat: number, layer: string | undefined) => void
}) {
  const clock = times.clockFor(beats)
  const placeOf = (beat: number) => clock(beat) * beatWidth
  const width = beats * beatWidth - 2
  return (
    <div className="absolute inset-x-0 top-full pt-1.5" style={{ height: lineRoom }} data-film-line>
      <div aria-hidden="true" className="relative h-0.75">
        {times.stirs.map(({ start, end }) => (
          <span
            key={start}
            className={cn("absolute inset-y-0 rounded-full", selected ? "bg-primary" : "bg-field-edge")}
            style={{ left: placeOf(start), width: Math.min(width, placeOf(end)) - placeOf(start) }}
          />
        ))}
      </div>
      <div
        className={cn(
          "relative h-5",
          selected
            ? null
            : "opacity-0 transition-opacity duration-150 group-hover/tile:opacity-100 focus-within:opacity-100",
        )}
      >
        {happeningsIn(times.moments, width, placeOf).map(({ words, left, seen, layer }) => (
          <Button
            key={`${words} ${String(seen)}`}
            type="button"
            variant={selected ? "quiet" : "muted"}
            size="moment"
            className="absolute top-0.5"
            style={{ left, maxWidth: width - left }}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => onGo(clock(seen), layer)}
          >
            <span className="truncate">{words}</span>
          </Button>
        ))}
      </div>
    </div>
  )
}
