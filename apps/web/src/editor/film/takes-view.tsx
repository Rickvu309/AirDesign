import type * as doom from "@airdesign/doom"
import type { Film } from "@airdesign/film"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { filmCopy } from "@/copy/film-copy"
import { edge } from "./film-stage"
import type { Take } from "./film-takes"
import { calm, MovingShot } from "./moving-shot"
import { shotFrom } from "./read-film"
import { ratios } from "./shot-pictures"
import type { FilmPlayer } from "./use-film-player"
import { gap, type Room, tilesIn, useRoom } from "./use-room"

const enters = { duration: 240, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }

function TakeTile({
  number,
  slide,
  take,
  film,
  player,
  size,
  allDrawn,
  drawnAs,
  onDrawn,
  onPick,
}: {
  readonly number: number
  readonly slide: doom.NodeId
  readonly take: Take
  readonly film: Film
  readonly player: FilmPlayer
  readonly size: Room
  readonly allDrawn: boolean
  readonly drawnAs: string
  readonly onDrawn: (drawn: string) => void
  readonly onPick: () => void
}) {
  const [watched, setWatched] = useState(false)
  const shot = useMemo(() => shotFrom(slide, take.shot), [slide, take.shot])
  const name = take.name === null ? null : filmCopy.ideas[take.name]
  const tellDrawn = useCallback(() => onDrawn(drawnAs), [onDrawn, drawnAs])
  return (
    <Button
      type="button"
      variant="photo-choice"
      size="bare"
      aria-label={filmCopy.take(number, name)}
      aria-pressed={number === 1}
      className="relative"
      style={{ ...size, backgroundColor: shot.ground }}
      onPointerEnter={() => setWatched(true)}
      onPointerLeave={() => setWatched(false)}
      onFocus={(event) => setWatched(event.currentTarget.matches(":focus-visible"))}
      onBlur={() => setWatched(false)}
      onClick={onPick}
    >
      <MovingShot {...{ player, film, shot, watched, allDrawn, ...size }} stillPasses={16} onDrawn={tellDrawn} />
      <span className="absolute top-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-[var(--shape-segment)] bg-white px-2 py-1.5 text-[length:var(--type-dense)] leading-none font-medium text-foreground shadow-[0_1px_2px_var(--black-10)]">
        <span className="text-muted-foreground tabular-nums">{number}</span>
        {name === null ? null : <span className="truncate">{name}</span>}
      </span>
    </Button>
  )
}

export function TakesView({
  slide,
  takes,
  again,
  film,
  player,
  below,
  onPick,
  onLeave,
}: {
  readonly slide: doom.NodeId
  readonly takes: readonly Take[]
  readonly again: number
  readonly film: Film
  readonly player: FilmPlayer
  readonly below: number
  readonly onPick: (index: number) => void
  readonly onLeave: () => void
}) {
  const [room, setHost] = useRoom()
  const grid = useRef<HTMLDivElement>(null)
  const [drawn, setDrawn] = useState<readonly string[]>([])
  const tellDrawn = useCallback((key: string) => setDrawn((held) => [...held, key]), [])
  const keyOf = (number: number) => `${slide} ${String(number === 1 ? 0 : again)} ${String(number)}`
  const size = tilesIn(room, ratios[film.shape])
  const measured = room.width > 0
  const { playing } = player
  useEffect(() => playing.subscribe(() => (playing.get() ? onLeave() : undefined)), [playing, onLeave])
  useLayoutEffect(() => {
    const shown = document.querySelector<HTMLCanvasElement>("canvas[data-film-stage]")
    const [first, ...others] = grid.current?.children ?? []
    const picture = first?.querySelector("canvas")
    if (shown === null || first === undefined || picture == null) return
    picture.getContext("2d")?.drawImage(shown, 0, 0, picture.width, picture.height)
    if (calm()) return
    const stage = shown.getBoundingClientRect()
    const to = first.getBoundingClientRect()
    const by = `translate(${String(stage.left - to.left)}px, ${String(stage.top - to.top)}px) scale(${String(stage.width / to.width)})`
    first.animate(
      [
        { transform: by, transformOrigin: "0 0" },
        { transform: "none", transformOrigin: "0 0" },
      ],
      enters,
    )
    for (const tile of others) tile.animate([{ opacity: 0 }, { opacity: 1 }], enters)
  }, [measured])
  return (
    <div
      role="group"
      aria-label={filmCopy.sideBySide}
      data-film-ideas="takes"
      className="absolute inset-0 bg-canvas"
      style={{ paddingInline: edge.side, paddingTop: edge.top, paddingBottom: below }}
    >
      <div ref={setHost} className="size-full">
        {measured ? (
          <div
            ref={grid}
            className="grid size-full place-content-center"
            style={{ gap, gridTemplateColumns: `repeat(${String(size.columns)}, ${String(size.width)}px)` }}
          >
            {takes.map((take, index) => {
              const key = keyOf(index + 1)
              return (
                <TakeTile
                  key={key}
                  number={index + 1}
                  slide={slide}
                  take={take}
                  film={film}
                  player={player}
                  size={{ width: size.width, height: size.height }}
                  allDrawn={takes.every((_, at) => drawn.includes(keyOf(at + 1)))}
                  drawnAs={key}
                  onDrawn={tellDrawn}
                  onPick={() => onPick(index)}
                />
              )
            })}
          </div>
        ) : null}
      </div>
    </div>
  )
}
