import { type PointerEvent as Pressed, useLayoutEffect, useRef, useSyncExternalStore } from "react"
import { EditorIcon } from "@/components/ui/editor-icons"
import { Button } from "@/components/ui/button"
import { filmCopy } from "@/copy/film-copy"
import { cn } from "@/lib/class-names"
import { gestureFor } from "@/lib/gestures"
import { useWatchedValue } from "@/lib/watched"
import { HistoryButtons } from "../shell/index"
import { beatsIn, beatsOf, clockShown, framesIn, lengthOf, rulerStep, shotAt, startOf } from "@/film-watch/film-time"
import { bounded, lengthLimits, tempoLimits } from "./film-writes"
import type { AnyFilm, FilmCut } from "@/film-read/read-film"
import { groundOf } from "@/film-watch/shot-ground"
import { ShotPictures } from "./shot-pictures"
import { useDragValue } from "./use-drag-value"
import { startsOf, startsWhile } from "./shot-order"
import type { FilmPlayer } from "@/film-watch/use-film-player"
import type { ShotMenu } from "./use-shot-menu"
import type { ShotMoving } from "./use-shot-move"
import { calm } from "./moving-shot"
import { useRoom } from "./use-room"

const leastBeat = 14
const tileHeight = 80
const tempoPixels = 3
const settle = { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }

export type FilmDraft =
  | { readonly kind: "tempo"; readonly bpm: number }
  | { readonly kind: "length"; readonly slide: FilmCut["slide"]; readonly beats: number; readonly span: number }

type Edits = {
  readonly onDraft: (draft: FilmDraft | null) => void
  readonly onTempo: (bpm: number) => void
  readonly onLength: (cut: FilmCut, beats: number) => void
  readonly onHistory: (kind: "undo" | "redo") => void
}

function Clock({ film, player }: { readonly film: AnyFilm; readonly player: FilmPlayer }) {
  const frame = useWatchedValue(player.frame)
  const now = clockShown(frame, film.fps)
  const end = clockShown(lengthOf(film), film.fps)
  return (
    <span className="text-[length:var(--type-dense)] text-muted-foreground tabular-nums" data-film-clock>
      <span className="font-medium text-foreground">{now}</span> / {end}
    </span>
  )
}

function Tempo({
  bpm,
  onDraft,
  onTempo,
  readOnly,
}: Pick<Edits, "onDraft" | "onTempo"> & { readonly bpm: number; readonly readOnly: boolean }) {
  const drag = useDragValue({
    label: filmCopy.tempo,
    said: `${String(bpm)} ${filmCopy.bpm}`,
    value: bpm,
    limits: tempoLimits,
    pixels: tempoPixels,
    bounded: (next) => bounded(tempoLimits, next),
    onDraft: (next) => onDraft(next === null ? null : { kind: "tempo", bpm: next }),
    onDone: onTempo,
  })
  return (
    <span
      {...(readOnly ? {} : drag)}
      data-film-tempo
      className={cn(
        "flex h-7 items-center gap-1 rounded-md px-2 text-[length:var(--type-dense)] tabular-nums select-none",
        readOnly ? null : "cursor-ew-resize touch-none hover:bg-black/4",
      )}
    >
      <span className="font-medium text-foreground">{bpm}</span>
      <span className="text-muted-foreground">{filmCopy.bpm}</span>
    </span>
  )
}

function Transport({
  film,
  player,
  readOnly,
  onDraft,
  onTempo,
  onHistory,
  onMenu,
}: Omit<Edits, "onLength"> & {
  readonly film: AnyFilm
  readonly player: FilmPlayer
  readonly readOnly: boolean
  readonly onMenu: (opener: HTMLElement) => void
}) {
  const playing = useWatchedValue(player.playing)
  return (
    <div className="flex h-12 shrink-0 items-center gap-3 px-3">
      <Button
        type="button"
        variant="play"
        size="icon"
        aria-label={playing ? filmCopy.pause : filmCopy.play}
        disabled={player.player === null}
        onClick={() => player.toggle()}
      >
        <EditorIcon name={playing ? "pause" : "play"} size={14} />
      </Button>
      <Clock film={film} player={player} />
      <Tempo bpm={film.bpm} readOnly={readOnly} onDraft={onDraft} onTempo={onTempo} />
      {readOnly ? null : (
        <span className="ml-auto flex items-center">
          <HistoryButtons onHistory={onHistory} className="text-quiet" />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={filmCopy.actions}
            aria-haspopup="menu"
            onClick={(event) => onMenu(event.currentTarget)}
          >
            <EditorIcon name="more" />
          </Button>
        </span>
      )}
    </div>
  )
}

function Ruler({ beats, beatWidth }: { readonly beats: number; readonly beatWidth: number }) {
  const step = rulerStep(beatWidth)
  return (
    <div aria-hidden="true" className="relative h-6 touch-none">
      {Array.from({ length: Math.ceil(beats / step) }, (_, index) => (
        <span
          key={index}
          className="absolute bottom-1 border-l border-field-edge pl-1 text-[length:var(--type-badge)] leading-none text-muted-foreground tabular-nums"
          style={{ left: index * step * beatWidth }}
        >
          {index * step + 1}
        </span>
      ))}
    </div>
  )
}

function Playhead({
  film,
  player,
  beatWidth,
}: {
  readonly film: AnyFilm
  readonly player: FilmPlayer
  readonly beatWidth: number
}) {
  const frame = useWatchedValue(player.frame)
  return (
    <div
      data-film-playhead
      className="pointer-events-none absolute inset-y-0 left-0 w-px bg-primary"
      style={{ transform: `translateX(${String(beatsIn(film, frame) * beatWidth)}px)` }}
    >
      <span className="absolute top-0.5 -left-1.5 h-3.5 w-3 rounded-t-xs rounded-b-full bg-primary" />
    </div>
  )
}

function LengthHandle({
  cut,
  beats,
  span,
  beatWidth,
  onDraft,
  onLength,
}: Pick<Edits, "onDraft" | "onLength"> & {
  readonly cut: FilmCut
  readonly beats: number
  readonly span: number
  readonly beatWidth: number
}) {
  const limits = lengthLimits(cut)
  const drag = useDragValue({
    label: filmCopy.length(cut.name),
    said: filmCopy.beats(beats),
    value: beats,
    limits,
    pixels: beatWidth,
    bounded: (next) => bounded(limits, next),
    onDraft: (next) => onDraft(next === null ? null : { kind: "length", slide: cut.slide, beats: next, span }),
    onDone: (next) => onLength(cut, next),
  })
  return (
    <span
      {...drag}
      data-film-length
      className="group/length peer absolute inset-y-0 right-0 z-10 flex w-3 cursor-ew-resize touch-none items-center justify-center rounded-r-md"
    >
      <span className="h-6 w-1 rounded-full bg-white opacity-0 shadow-[0_0_0_1px_var(--black-20)] transition-opacity duration-150 group-hover/tile:opacity-100 group-focus-visible/length:opacity-100 group-active/length:opacity-100 pointer-coarse:opacity-100" />
    </span>
  )
}

export function FilmTimeline({
  cuts,
  film,
  shown,
  player,
  span,
  readOnly,
  moving,
  shotMenu,
  onShot,
  ...edits
}: Edits & {
  readonly cuts: readonly FilmCut[]
  readonly film: AnyFilm
  readonly shown: AnyFilm
  readonly player: FilmPlayer
  readonly span: number | null
  readonly readOnly: boolean
  readonly moving: ShotMoving
  readonly shotMenu: ShotMenu
  readonly onShot: (slide: FilmCut["slide"]) => void
}) {
  const [room, setHost] = useRoom()
  const scroller = useRef<HTMLDivElement>(null)
  const touched = useRef(false)
  const total = beatsOf(shown)
  const fits = span ?? total
  const beatWidth = Math.max(leastBeat, room.width / fits)
  const current = useSyncExternalStore(player.frame.subscribe, () => shotAt(shown, player.frame.get()))
  useLayoutEffect(() => {
    const follow = () => {
      const strip = scroller.current
      if (strip === null) return
      const at = beatsIn(shown, player.frame.get()) * beatWidth
      const past = at > strip.scrollLeft + room.width
      if (at < strip.scrollLeft || (past && player.playing.get())) strip.scrollLeft = at
      else if (past) strip.scrollLeft = at - room.width
    }
    return player.frame.subscribe(follow)
  }, [player.frame, player.playing, shown, beatWidth, room.width])
  const seekTo = (event: Pressed<HTMLElement>) => {
    const track = event.currentTarget.getBoundingClientRect()
    player.scrub(framesIn(shown, (event.clientX - track.left) / beatWidth))
  }
  const lengths = cuts.map((cut, index) => shown.shots[index]?.beats ?? cut.shot.beats)
  const starts = startsOf(lengths)
  const carried = cuts.findIndex(({ slide }) => slide === moving.move?.slide)
  const lefts = moving.move === null || carried === -1 ? starts : startsWhile(lengths, carried, moving.move.beat)
  const last = useRef<{ readonly tile: HTMLElement; readonly left: number } | null>(null)
  useLayoutEffect(() => {
    const track = scroller.current?.querySelector("[data-film-carried]")
    if (track instanceof HTMLElement) {
      last.current = { tile: track, left: (lefts[carried] ?? 0) * beatWidth }
      return
    }
    const was = last.current
    last.current = null
    if (was === null || calm()) return
    const by = was.left - was.tile.offsetLeft
    was.tile.animate([{ transform: `translateX(${String(by)}px)` }, { transform: "none" }], settle)
  })
  return (
    <section
      aria-label={filmCopy.timeline}
      className="flex shrink-0 flex-col border-t border-line bg-white pb-3"
      data-film-timeline
    >
      <Transport
        film={shown}
        player={player}
        readOnly={readOnly}
        onMenu={(opener) => {
          const cut = cuts[current]
          if (cut !== undefined) shotMenu.openFrom(cut.slide, opener)
        }}
        {...edits}
      />
      <div ref={scroller} className="overflow-x-auto overflow-y-hidden px-3">
        <div ref={setHost}>
          <div
            className="relative"
            style={{ width: total * beatWidth }}
            onPointerDown={(event) => {
              touched.current = event.pointerType === "touch"
              const tile = event.target instanceof Element ? event.target.closest("[data-film-shot]") : null
              if (event.button !== 0 || (touched.current && tile !== null)) return
              event.currentTarget.setPointerCapture(event.pointerId)
              seekTo(event)
              const slide = cuts.find((cut) => cut.slide === tile?.getAttribute("data-film-shot"))?.slide
              if (slide !== undefined) onShot(slide)
              if (readOnly || tile === null || slide === undefined || scroller.current === null) return
              moving.take(event, { slide, tile, beatWidth, strip: scroller.current })
            }}
            onPointerMove={(event) => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
              if (!moving.carry(event, beatWidth)) seekTo(event)
            }}
            onPointerUp={moving.drop}
            onPointerCancel={moving.cancel}
            onLostPointerCapture={moving.cancel}
          >
            <Ruler beats={total} beatWidth={beatWidth} />
            <ol className="relative touch-pan-x" style={{ height: tileHeight }}>
              {cuts.map((cut, index) => {
                const beats = lengths[index] ?? 0
                const left = (starts[index] ?? 0) * beatWidth
                const width = beats * beatWidth - 2
                const shift = (lefts[index] ?? 0) * beatWidth - left
                const name = cut.name === "" ? filmCopy.unnamed(index + 1) : cut.name
                return (
                  <li
                    key={cut.slide}
                    data-film-shot={cut.slide}
                    data-film-carried={index === carried ? "" : undefined}
                    className={cn(
                      "group/tile absolute inset-y-0 rounded-md",
                      index === current ? "shadow-[0_0_0_2px_var(--primary)]" : null,
                      carried === -1
                        ? null
                        : index === carried
                          ? "z-20 cursor-grabbing shadow-[0_0_0_2px_var(--primary),0_8px_20px_var(--black-20)]"
                          : "transition-transform duration-200 ease-out motion-reduce:transition-none",
                    )}
                    style={{ left, width, ...(carried === -1 ? {} : { transform: `translateX(${String(shift)}px)` }) }}
                    onFocus={(event) => {
                      if (index !== current && event.target.matches(":focus-visible"))
                        player.scrub(startOf(shown, index))
                    }}
                    onContextMenu={(event) => {
                      if (readOnly) return
                      if (index !== current) player.scrub(startOf(shown, index))
                      shotMenu.openAt(cut.slide, event)
                    }}
                  >
                    <Button
                      type="button"
                      variant="shot-tile"
                      size="bare"
                      aria-label={filmCopy.shot(index + 1, name, beats)}
                      aria-current={index === current ? "true" : undefined}
                      className="absolute inset-0"
                      style={{ backgroundColor: groundOf(cut.shot) }}
                      onKeyUp={(event) => {
                        if (gestureFor(event, "film") === "film-play") event.preventDefault()
                      }}
                      onClick={(event) => {
                        if (event.detail !== 0 && !touched.current) return
                        onShot(cut.slide)
                        player.scrub(startOf(shown, index))
                      }}
                    >
                      <ShotPictures
                        player={player.player}
                        film={film}
                        shot={cut.shot}
                        width={cut.shot.beats * beatWidth}
                        height={tileHeight}
                        redraws={player.redraws}
                      />
                      <span className="absolute top-1.5 left-1.5 max-w-[calc(100%-0.75rem)] truncate rounded-[var(--shape-segment)] bg-white px-1.5 py-1 text-[length:var(--type-badge)] leading-none font-medium text-foreground shadow-[0_1px_2px_var(--black-10)]">
                        {name}
                      </span>
                    </Button>
                    {readOnly ? null : (
                      <LengthHandle
                        cut={{ ...cut, name }}
                        beats={beats}
                        span={fits}
                        beatWidth={beatWidth}
                        onDraft={edits.onDraft}
                        onLength={edits.onLength}
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3.5 bottom-1.5 rounded-[var(--shape-segment)] bg-white px-1.5 py-1 text-[length:var(--type-badge)] leading-none text-foreground tabular-nums opacity-0 shadow-[0_1px_2px_var(--black-10)] group-hover/tile:opacity-100 peer-focus-visible:opacity-100 peer-active:opacity-100"
                    >
                      {filmCopy.beats(beats)}
                    </span>
                  </li>
                )
              })}
            </ol>
            {carried === -1 ? <Playhead film={shown} player={player} beatWidth={beatWidth} /> : null}
          </div>
        </div>
      </div>
    </section>
  )
}
