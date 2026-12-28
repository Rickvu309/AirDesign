import { useState } from "react"
import { composing } from "@/lib/composing"
import { gestureFor } from "@/lib/gestures"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Slider } from "@/components/ui/slider"
import { filmTimeCopy as words } from "@/copy/film-time-copy"
import { limitsOf, type Room, sharedOut } from "./lengths"
import { Shorter } from "./shorter"

const longer = 1.5

export function VideoLength({
  rooms,
  bpm,
  shown,
  onDraft,
  onDone,
  onAsk,
  onHistory,
}: {
  readonly rooms: readonly Room[]
  readonly bpm: number
  readonly shown: string
  readonly onDraft: (lengths: readonly number[] | null) => void
  readonly onDone: (lengths: readonly number[]) => void
  readonly onAsk: (seconds: number) => void
  readonly onHistory: (kind: "undo" | "redo") => void
}) {
  const [open, setOpen] = useState(false)
  const [held, setHeld] = useState<number | null>(null)
  const totalOf = (all: readonly number[]) => all.reduce((sum, each) => sum + each, 0)
  const beats = totalOf(rooms.map((room) => room.beats))
  const least = totalOf(rooms.map((room) => room.least))
  const largest = totalOf(rooms.map((room) => limitsOf(room).max))
  const made = totalOf(rooms.map((room) => room.made))
  const [most, setMost] = useState(beats)
  const seconds = (count: number) => (count * 60) / bpm
  const now = held ?? beats
  const land = () => {
    if (held === null) return
    setHeld(null)
    onDraft(null)
    if (held !== beats) onDone(sharedOut(rooms, held))
  }
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setMost(Math.max(made, Math.ceil(beats * longer)))
        else land()
        setOpen(next)
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="muted"
            size="xs"
            className="-ml-0.5"
            aria-label={`${words.length}, ${words.lasts(seconds(beats))}`}
          />
        }
      >
        {shown}
      </PopoverTrigger>
      <PopoverContent side="top" align="start" sideOffset={8} aria-label={words.length}>
        <div
          className="flex h-8 items-center gap-3 text-[length:var(--type-dense)]"
          onPointerUp={land}
          onKeyDown={(event) => {
            if (composing(event)) return
            const gesture = gestureFor(event.nativeEvent, "editor")
            if (gesture !== "undo" && gesture !== "redo") return
            event.preventDefault()
            land()
            onHistory(gesture)
          }}
          onKeyUp={land}
          onBlur={land}
        >
          <label className="flex min-w-0 flex-1 items-center gap-3">
            <span className="shrink-0 text-muted-foreground">{words.length}</span>
            <Slider
              min={least}
              max={Math.min(largest, Math.max(most, beats))}
              step={0.5}
              value={now}
              words={words.lasts(seconds(now))}
              onChange={(next) => {
                setHeld(next)
                onDraft(sharedOut(rooms, next))
              }}
              className="flex-1"
            />
          </label>
          <span className="w-11 shrink-0 text-right tabular-nums">{words.short(seconds(now))}</span>
        </div>
        {now > least ? null : (
          <Shorter
            onAsk={() => {
              setOpen(false)
              onAsk(seconds(now))
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  )
}
