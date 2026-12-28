import * as doom from "@airdesign/doom"
import { Image, LayoutGrid, Layers2, Orbit, Spline, Video } from "lucide-react"
import { type RefObject, useCallback, useId, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { floatShadow, surfaceShadow } from "@/components/ui/shadows"
import { filmCopy } from "@/copy/film-copy"
import { cn } from "@/lib/class-names"
import { type Idea, type IdeaGroup, ideasFor, type Thing } from "./film-ideas"
import { MovingShot, quickPasses } from "./moving-shot"
import type { Material } from "./film-photos"
import { roomForNew } from "./film-takes"
import { PhotoRow, PhotoTools } from "./photo-tray"
import { type AnyFilm, type FilmRead, isPhotoCut, type PhotoCut, shotFrom } from "@/film-read/read-film"
import { ratios } from "./shot-pictures"
import type { FilmPhotos } from "./use-film-photos"
import type { FilmPlayer } from "@/film-watch/use-film-player"

export type FilmTool = IdeaGroup | "takes" | "photos"

export const trayHeight = 94
export const barHeight = 40

const tileHeight = 58
const groups = [
  { group: "animate", Icon: Spline },
  { group: "around", Icon: Orbit },
  { group: "clone", Icon: Layers2 },
  { group: "camera", Icon: Video },
] as const satisfies readonly { readonly group: IdeaGroup; readonly Icon: typeof Orbit }[]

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
  readonly cut: PhotoCut
  readonly film: AnyFilm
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
        <MovingShot
          {...{ player, film, shot, watched, allDrawn, onDrawn }}
          width={Math.round(tileHeight * Math.min(ratios[film.shape], ratios["16:9"]))}
          height={tileHeight}
          stillPasses={quickPasses}
        />
      </Button>
      <span aria-hidden="true" className="px-0.5 text-[length:var(--type-badge)] leading-none text-foreground">
        {name}
      </span>
    </li>
  )
}

type Choosing = {
  readonly cut: PhotoCut
  readonly thing: Thing
  readonly film: AnyFilm
  readonly player: FilmPlayer
  readonly onPick: (cut: PhotoCut, idea: Idea) => void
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

const divider = <span aria-hidden="true" className="mx-1 h-4 w-px bg-line" />

export function IdeaTray({
  open,
  opener,
  deck,
  read,
  photos,
  cut,
  thing,
  film,
  player,
  onOpen,
  onAgain,
  onPick,
}: Omit<Choosing, "thing"> & {
  readonly open: FilmTool | null
  readonly opener: RefObject<HTMLButtonElement | null>
  readonly deck: string
  readonly read: FilmRead
  readonly photos: FilmPhotos
  readonly thing: Material | undefined
  readonly onOpen: (tool: FilmTool | null) => void
  readonly onAgain: () => void
}) {
  const row = useId()
  const saved = (cut.kept.takes?.length ?? 0) + 1
  const lead = cut.kept.actors[0]?.cast
  const button = (tool: FilmTool, hasRow = true) => ({
    ref: open === tool ? opener : null,
    type: "button" as const,
    variant: "film-tool" as const,
    size: "dense" as const,
    "aria-expanded": open === tool,
    "aria-controls": hasRow && open === tool ? row : undefined,
    onClick: () => onOpen(open === tool ? null : tool),
  })
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col-reverse items-center gap-2 px-3">
      <div
        role="group"
        aria-label={filmCopy.tools}
        data-film-tools
        className={cn("pointer-events-auto flex items-center gap-0.5 rounded-xl bg-white p-1", surfaceShadow)}
        style={{ height: barHeight }}
      >
        <Button {...button("photos")}>
          <Image aria-hidden="true" />
          {filmCopy.photos.title}
        </Button>
        {open === "photos" && thing !== undefined && lead !== undefined ? (
          <PhotoTools
            cuts={read.cuts.filter(isPhotoCut)}
            lead={{ id: lead, material: thing }}
            photos={photos}
            onUsed={() => opener.current?.focus()}
          />
        ) : null}
        {thing === undefined ? null : (
          <>
            {divider}
            {groups.map(({ group, Icon }) => (
              <Button key={group} {...button(group)}>
                <Icon aria-hidden="true" />
                {filmCopy.groups[group]}
              </Button>
            ))}
            {divider}
            <Button {...button("takes", false)}>
              <LayoutGrid aria-hidden="true" />
              {filmCopy.takes}
              {saved === 1 ? null : <span className="tabular-nums opacity-70">{saved}</span>}
            </Button>
            {open === "takes" && roomForNew(cut.kept, thing) ? (
              <Button type="button" variant="film-tool" size="dense" onClick={onAgain}>
                {filmCopy.newTakes}
              </Button>
            ) : null}
          </>
        )}
      </div>
      {open === "photos" ? <PhotoRow id={row} deck={deck} cut={cut} wide={read.wide} photos={photos} /> : null}
      {open === null || open === "takes" || open === "photos" || thing === undefined ? null : (
        <Row key={open} id={row} group={open} {...{ cut, thing, film, player, onPick }} />
      )}
    </div>
  )
}
