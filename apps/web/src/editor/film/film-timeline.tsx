import type * as doom from "@airdesign/doom"
import {
  type PointerEvent as Pressed,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { EditorIcon } from "@/components/ui/editor-icons"
import { Button } from "@/components/ui/button"
import { Dots } from "@/components/ui/dots"
import { filmCopy } from "@/copy/film-copy"
import { filmTimeCopy as time } from "@/copy/film-time-copy"
import { cn } from "@/lib/class-names"
import { useMediaQuery } from "@/lib/screen-layout"
import { gestureFor } from "@/lib/gestures"
import { useWatchedValue } from "@/lib/watched"
import { type Music, SoundControl } from "../film-sound/index"
import { HistoryButtons } from "../shell/index"
import { beatsIn, beatsOf, clockShown, framesIn, lengthOf, shotAt, startOf } from "@/film-watch/film-time"
import { lineRoom, ShotLine } from "../film-moments/index"
import { limitsOf, type Room, Ruler, ShorterNote, useDragValue, VideoLength } from "../film-time/index"
import { bounded } from "./film-writes"
import type { FilmTimes } from "./use-times"
import type { AnyFilm, FilmCut } from "@/film-read/read-film"
import { groundOf } from "@/film-watch/shot-ground"
import { ShotPictures } from "./shot-pictures"
import { startsOf, startsWhile } from "./shot-order"
import type { FilmPlayer } from "@/film-watch/use-film-player"
import type { ShotMenu } from "./use-shot-menu"
import type { ShotMoving } from "./use-shot-move"
import { calm } from "./moving-shot"
import { useRoom } from "./use-room"

const leastBeat = 14
const tileHeights = { tall: 80, short: 54 }
const toLines = 9
const nextWidth = 80
const settle = { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }

type Edits = {
  readonly music: Music
  readonly onAsk: (text: string) => void
  readonly onThing: (slide: doom.NodeId, layer: string) => void
  readonly onHistory: (kind: "undo" | "redo") => void
}

function Clock({
  film,
  player,
  children,
}: {
  readonly film: AnyFilm
  readonly player: FilmPlayer
  readonly children: (end: string) => ReactNode
}) {
  const frame = useWatchedValue(player.frame)
  return (
    <span
      className="flex items-center text-[length:var(--type-dense)] text-muted-foreground tabular-nums"
      data-film-clock
    >
      <span className="font-medium text-foreground">{clockShown(frame, film.fps)}</span>
      <span className="whitespace-pre"> / </span>
      {children(clockShown(lengthOf(film), film.fps))}
    </span>
  )
}

function Transport({
  film,
  player,
  readOnly,
  music,
  onHistory,
  onMenu,
  length,
}: Pick<Edits, "music" | "onHistory"> & {
  readonly film: AnyFilm
  readonly player: FilmPlayer
  readonly readOnly: boolean
  readonly onMenu: (opener: HTMLElement) => void
  readonly length: (end: string) => ReactNode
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
      <SoundControl film={film} player={player} music={readOnly ? null : music} />
      <Clock film={film} player={player}>
        {readOnly ? (end) => end : length}
      </Clock>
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

function Playhead({
  film,
  player,
  beatWidth,
  below,
}: {
  readonly film: AnyFilm
  readonly player: FilmPlayer
  readonly beatWidth: number
  readonly below: number
}) {
  const frame = useWatchedValue(player.frame)
  return (
    <div
      data-film-playhead
      className="pointer-events-none absolute top-0 left-0 w-px bg-primary"
      style={{ bottom: below, transform: `translateX(${String(beatsIn(film, frame) * beatWidth)}px)` }}
    >
      <span className="absolute top-0.5 -left-1.5 h-3.5 w-3 rounded-t-xs rounded-b-full bg-primary" />
    </div>
  )
}

function LengthHandle({
  name,
  said,
  beats,
  room,
  beatWidth,
  onDraft,
  onLength,
  onPast,
}: {
  readonly name: string
  readonly said: string
  readonly beats: number
  readonly room: Room
  readonly beatWidth: number
  readonly onDraft: (beats: number | null) => void
  readonly onLength: (beats: number) => void
  readonly onPast: (handle: HTMLElement | null) => void
}) {
  const limits = limitsOf(room)
  const drag = useDragValue({
    label: filmCopy.length(name),
    said,
    value: beats,
    limits,
    pixels: beatWidth,
    bounded: (next) => bounded(limits, next),
    onPast,
    onDraft,
    onDone: onLength,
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
  times: {
    lengths: { rooms, times, present, draft, onDraft, onLength },
    moments: { held, onHold, onMoved },
  },
  readOnly,
  toCome,
  moving,
  shotMenu,
  onAsk,
  onThing,
  ...edits
}: Edits & {
  readonly cuts: readonly FilmCut[]
  readonly film: AnyFilm
  readonly shown: AnyFilm
  readonly player: FilmPlayer
  readonly times: FilmTimes
  readonly readOnly: boolean
  readonly toCome: boolean
  readonly moving: ShotMoving
  readonly shotMenu: ShotMenu
}) {
  const [room, setHost] = useRoom()
  const isLow = useMediaQuery("(max-height: 799px)")
  const tileHeight = tileHeights[isLow ? "short" : "tall"]
  const scroller = useRef<HTMLDivElement>(null)
  const touched = useRef(false)
  const total = beatsOf(shown)
  const fits = draft?.span ?? total
  const next = toCome ? nextWidth : 0
  const beatWidth = Math.max(leastBeat, (room.width - next) / fits)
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
  const lines = lineRoom(present, beatWidth, isLow)
  const secondsIn = (beats: number) => (beats * 60) / film.bpm
  const lengthsOf = (all: readonly number[]) => new Map(cuts.map(({ slide }, index) => [slide, all[index] ?? 0]))
  const [limit, setLimit] = useState<{ readonly handle: HTMLElement; readonly slide: FilmCut["slide"] } | null>(null)
  const lengths = cuts.map((cut, index) => shown.shots[index]?.beats ?? cut.shot.beats)
  const starts = startsOf(lengths)
  const limited = cuts.findIndex(({ slide }) => slide === limit?.slide)
  const isShortest = limited >= 0 && lengths[limited]! <= rooms[limited]!.least + 0.5
  if (limit !== null && !isShortest) setLimit(null)
  const closeLimit = useCallback(() => setLimit(null), [])
  const seeIn = (index: number, beat: number) => {
    const to = startOf(shown, index) + Math.floor(framesIn(shown, beat))
    player.scrub(Math.min(to, startOf(shown, index + 1) - 1))
  }
  const nameOf = (index: number) => cuts[index]?.name || filmCopy.unnamed(index + 1)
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
      onKeyDown={(event) => {
        if (gestureFor(event, "element") === "edit-text") event.stopPropagation()
      }}
    >
      <Transport
        film={shown}
        player={player}
        readOnly={readOnly}
        onMenu={(opener) => {
          const cut = cuts[current]
          if (cut !== undefined) shotMenu.openFrom(cut.slide, opener)
        }}
        length={(end) => (
          <VideoLength
            rooms={rooms}
            bpm={film.bpm}
            shown={end}
            onDraft={(all) => onDraft(all === null ? null : { lengths: lengthsOf(all), span: fits })}
            onDone={(all) => onLength(lengthsOf(all))}
            onAsk={(long) => onAsk(time.shorterVideo(long))}
            onHistory={edits.onHistory}
          />
        )}
        {...edits}
      />
      <div ref={scroller} className="overflow-x-auto overflow-y-hidden px-3">
        <div ref={setHost} className="flex items-end">
          <div
            className="relative shrink-0"
            style={{ width: total * beatWidth }}
            onPointerDown={(event) => {
              touched.current = event.pointerType === "touch"
              const tile = event.target instanceof Element ? event.target.closest("[data-film-shot]") : null
              if (event.button !== 0 || (touched.current && tile !== null)) return
              event.currentTarget.setPointerCapture(event.pointerId)
              seekTo(event)
              const slide = cuts.find((cut) => cut.slide === tile?.getAttribute("data-film-shot"))?.slide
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
            <Ruler seconds={secondsIn(total)} secondWidth={(beatWidth * film.bpm) / 60} />
            <ol className="relative touch-pan-x" style={{ height: tileHeight }}>
              {cuts.map((cut, index) => {
                const beats = lengths[index] ?? 0
                const timed = (draft === null ? present : times)[index]
                const left = (starts[index] ?? 0) * beatWidth
                const width = beats * beatWidth - 2
                const shift = (lefts[index] ?? 0) * beatWidth - left
                const name = nameOf(index)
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
                      aria-label={filmCopy.shot(index + 1, name, time.lasts(secondsIn(beats)))}
                      aria-current={index === current ? "true" : undefined}
                      className="group/shot absolute inset-0"
                      onKeyUp={(event) => {
                        if (gestureFor(event, "film") === "film-play") event.preventDefault()
                      }}
                      onClick={(event) => {
                        if (event.detail !== 0 && !touched.current) return
                        player.scrub(startOf(shown, index))
                      }}
                    >
                      <span
                        className={cn(
                          "absolute inset-0 transition-opacity duration-150",
                          index === current || index === carried
                            ? null
                            : "opacity-85 group-hover/tile:opacity-100 group-focus-visible/shot:opacity-100",
                        )}
                        style={{ backgroundColor: groundOf(cut.shot) }}
                      >
                        <ShotPictures
                          player={player.player}
                          film={film}
                          shot={cut.shot}
                          width={cut.shot.beats * beatWidth}
                          height={tileHeight}
                          redraws={player.redraws}
                        />
                      </span>
                      <span
                        className={cn(
                          "absolute top-1.5 left-1.5 max-w-[calc(100%-0.75rem)] truncate rounded-[var(--shape-segment)] bg-white px-1.5 py-1 text-[length:var(--type-badge)] leading-none font-medium text-foreground shadow-[0_1px_2px_var(--black-10)]",
                          index === current || index === carried
                            ? null
                            : "opacity-0 group-hover/tile:opacity-100 group-focus-visible/shot:opacity-100",
                        )}
                      >
                        {name}
                      </span>
                    </Button>
                    {readOnly ? null : (
                      <LengthHandle
                        name={name}
                        said={time.lasts(secondsIn(beats))}
                        beats={beats}
                        room={rooms[index]!}
                        beatWidth={beatWidth}
                        onDraft={(next) =>
                          onDraft(next === null ? null : { lengths: new Map([[cut.slide, next]]), span: fits })
                        }
                        onLength={(next) => onLength(new Map([[cut.slide, next]]))}
                        onPast={(handle) => setLimit(handle && { handle, slide: cut.slide })}
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3.5 bottom-1.5 rounded-[var(--shape-segment)] bg-white px-1.5 py-1 text-[length:var(--type-badge)] leading-none text-foreground tabular-nums opacity-0 shadow-[0_1px_2px_var(--black-10)] group-hover/tile:opacity-100 peer-focus-visible:opacity-100 peer-active:opacity-100"
                    >
                      {time.short(secondsIn(beats))}
                    </span>
                    {timed === undefined || (isLow && index !== current) ? null : (
                      <ShotLine
                        slide={cut.slide}
                        times={timed}
                        beats={beats}
                        at={{ start: starts[index] ?? 0, bpm: film.bpm, beatWidth, total }}
                        selected={index === current}
                        low={
                          isLow
                            ? {
                                frame: player.frame,
                                beat: () => beatsIn(shown, player.frame.get()) - (starts[index] ?? 0),
                              }
                            : null
                        }
                        pulls={
                          readOnly || draft !== null
                            ? null
                            : { held, onHold, onMoved, onSee: (beat) => seeIn(index, beat) }
                        }
                        onGo={(beat, layer) => {
                          seeIn(index, beat)
                          if (layer !== undefined) onThing(cut.slide, layer)
                        }}
                      />
                    )}
                  </li>
                )
              })}
            </ol>
            <div style={{ height: lines }} />
            {carried === -1 ? (
              <Playhead film={shown} player={player} beatWidth={beatWidth} below={lines - toLines} />
            ) : null}
          </div>
          {toCome ? (
            <span
              data-film-to-come
              className="flex shrink-0 items-center justify-center rounded-md bg-muted"
              style={{ width: nextWidth, height: tileHeight }}
            >
              <Dots size={23} />
            </span>
          ) : null}
        </div>
      </div>
      <ShorterNote
        handle={limit?.handle ?? null}
        onAsk={() => onAsk(time.shorterShot(nameOf(limited), secondsIn(lengths[limited]!)))}
        onClose={closeLimit}
      />
    </section>
  )
}
