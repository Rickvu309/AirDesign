import * as doom from "@airdesign/doom"
import type { Film, Shot } from "@airdesign/film"
import { Layers2, Orbit, Spline, Video } from "lucide-react"
import { type RefObject, useCallback, useEffect, useId, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { floatShadow, surfaceShadow } from "@/components/ui/shadows"
import { filmCopy } from "@/copy/film-copy"
import { cn } from "@/lib/class-names"
import { useWatchedValue } from "../shell/index"
import { type Idea, type IdeaGroup, ideasFor, type Thing } from "./film-ideas"
import { framesIn } from "./film-time"
import { type FilmCut, shotFrom } from "./read-film"
import { ratios } from "./shot-pictures"
import type { FilmPlayer } from "./use-film-player"

export const trayHeight = 94
export const barHeight = 40

const tileHeight = 58
const restsAt = 0.6
const groups = [
  { group: "animate", Icon: Spline },
  { group: "around", Icon: Orbit },
  { group: "clone", Icon: Layers2 },
  { group: "camera", Icon: Video },
] as const satisfies readonly { readonly group: IdeaGroup; readonly Icon: typeof Orbit }[]

export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))

function Moving({
  player: { player, playing, trouble },
  film: { bpm, fps, shape, material },
  shot,
  watched,
  allDrawn,
  onDrawn,
}: {
  readonly player: FilmPlayer
  readonly film: Film
  readonly shot: Shot
  readonly watched: boolean
  readonly allDrawn: boolean
  readonly onDrawn: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [shown, setShown] = useState(false)
  const busy = useWatchedValue(playing)
  const moves = !busy && trouble === null && (watched || (allDrawn && !shown))
  const width = Math.round(tileHeight * Math.min(ratios[shape], ratios["16:9"]))
  const scale = Math.min(2, window.devicePixelRatio)
  const across = Math.round(width * scale)
  const down = Math.round(tileHeight * scale)
  const drawnOnce = useRef(false)
  useEffect(() => {
    if (player === null) return
    let left = false
    const frames = framesIn({ bpm, fps }, shot.beats)
    const paint = async (frame: number, passes: number) => {
      const image = await player.draw(shot, Math.floor(frame), { width: across, height: down }, passes)
      if (!left && image !== null) canvas.current?.getContext("2d")?.drawImage(image, 0, 0)
      image?.close()
      return image !== null
    }
    const run = async () => {
      let drawn = await paint(frames * restsAt, 4)
      if (left) return
      if (!drawnOnce.current) {
        drawnOnce.current = true
        onDrawn()
      }
      if (!moves || calm()) return
      const began = await nextFrame()
      while (!left && drawn) {
        const gone = (((await nextFrame()) - began) / 1000) * fps
        if (!watched && gone >= frames) {
          setShown(true)
          return
        }
        drawn = await paint((frames * restsAt + gone) % frames, 2)
      }
    }
    void run()
    return () => {
      left = true
    }
  }, [player, shot, bpm, fps, material, across, down, moves, watched, onDrawn])
  return <canvas ref={canvas} width={across} height={down} className="block" style={{ width, height: tileHeight }} />
}

function Tile({
  idea,
  group,
  cut,
  film,
  player,
  allDrawn,
  onDrawn,
  onPick,
}: {
  readonly idea: Idea
  readonly group: IdeaGroup
  readonly cut: FilmCut
  readonly film: Film
  readonly player: FilmPlayer
  readonly allDrawn: boolean
  readonly onDrawn: () => void
  readonly onPick: (idea: Idea) => void
}) {
  const [watched, setWatched] = useState(false)
  const shot = useMemo(() => shotFrom(cut.slide, idea.shot), [cut.slide, idea.shot])
  const name = filmCopy.ideas[idea.name]
  return (
    <li className="flex shrink-0 flex-col gap-1.5">
      <Button
        type="button"
        variant="photo-choice"
        size="bare"
        aria-label={filmCopy.choice(filmCopy.groups[group], name)}
        aria-pressed={doom.sameValue(idea.shot, cut.kept)}
        style={{ backgroundColor: shot.ground }}
        onPointerEnter={() => setWatched(true)}
        onPointerLeave={() => setWatched(false)}
        onFocus={(event) => setWatched(event.currentTarget.matches(":focus-visible"))}
        onBlur={() => setWatched(false)}
        onClick={() => onPick(idea)}
      >
        <Moving player={player} film={film} shot={shot} watched={watched} allDrawn={allDrawn} onDrawn={onDrawn} />
      </Button>
      <span aria-hidden="true" className="px-0.5 text-[length:var(--type-badge)] leading-none text-foreground">
        {name}
      </span>
    </li>
  )
}

type Choosing = {
  readonly cut: FilmCut
  readonly thing: Thing
  readonly film: Film
  readonly player: FilmPlayer
  readonly onPick: (cut: FilmCut, idea: Idea) => void
}

function Row({
  id,
  group,
  cut,
  thing,
  film,
  player,
  onPick,
}: Choosing & { readonly id: string; readonly group: IdeaGroup }) {
  const { kept } = cut
  const ideas = useMemo(() => ideasFor(group, kept, thing), [group, kept, thing])
  const [drawn, setDrawn] = useState(0)
  const tellDrawn = useCallback(() => setDrawn((count) => count + 1), [])
  return (
    <ul
      id={id}
      aria-label={filmCopy.groups[group]}
      data-film-ideas={group}
      className={cn("pointer-events-auto flex max-w-full gap-2 overflow-x-auto rounded-xl bg-white p-2.5", floatShadow)}
      style={{ height: trayHeight }}
    >
      {ideas.map((idea) => (
        <Tile
          key={idea.name}
          idea={idea}
          group={group}
          cut={cut}
          film={film}
          player={player}
          allDrawn={drawn >= ideas.length}
          onDrawn={tellDrawn}
          onPick={(picked) => onPick(cut, picked)}
        />
      ))}
    </ul>
  )
}

export function IdeaTray({
  open,
  opener,
  cut,
  thing,
  film,
  player,
  onOpen,
  onPick,
}: Choosing & {
  readonly open: IdeaGroup | null
  readonly opener: RefObject<HTMLButtonElement | null>
  readonly onOpen: (group: IdeaGroup | null) => void
}) {
  const row = useId()
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col-reverse items-center gap-2 px-3">
      <div
        role="group"
        aria-label={filmCopy.tools}
        className={cn("pointer-events-auto flex items-center gap-0.5 rounded-xl bg-white p-1", surfaceShadow)}
        style={{ height: barHeight }}
      >
        {groups.map(({ group, Icon }) => (
          <Button
            key={group}
            ref={open === group ? opener : null}
            type="button"
            variant="film-tool"
            size="dense"
            aria-expanded={open === group}
            aria-controls={open === group ? row : undefined}
            onClick={() => onOpen(open === group ? null : group)}
          >
            <Icon aria-hidden="true" />
            {filmCopy.groups[group]}
          </Button>
        ))}
      </div>
      {open === null ? null : <Row key={open} id={row} group={open} {...{ cut, thing, film, player, onPick }} />}
    </div>
  )
}
