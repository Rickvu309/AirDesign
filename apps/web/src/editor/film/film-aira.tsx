import type * as doom from "@airdesign/doom"
import type { OpenFilm } from "@airdesign/film"
import { createContext, type RefObject, useCallback, useContext, useMemo } from "react"
import { AiraDeckPanel, type SlidePicture } from "@/aira/aira-deck-panel"
import type { AiraNow, AiraRemote } from "@/aira/aira-remote"
import type { AiraTarget } from "@/aira/aira-target"
import { filmCopy } from "@/copy/film-copy"
import { useDoomSlice } from "@/lib/doom-slice"
import type { EditorClient } from "../deck-session/index"
import { type EditorStart, ResizablePanel } from "../shell/index"
import { FilmTray } from "./film-tray"
import { type AnyFilm, filmOf, type FilmRead, type ReadLayers, readFilm } from "@/film-read/read-film"
import { filmSuggestions, sameSuggestions } from "./film-starters"
import { ratios, ShotPicture } from "./shot-pictures"
import type { FilmPhotos } from "./use-film-photos"
import type { EditingRuns } from "@/editing/use-editing-now"

const Drawer = createContext<{
  readonly drawer: { readonly player: OpenFilm | null; readonly redraws: number }
  readonly layers: ReadLayers | null
}>({ drawer: { player: null, redraws: 0 }, layers: null })

const ShotThumb: SlidePicture = function ShotThumb({ view, slide, width }) {
  const { drawer, layers } = useContext(Drawer)
  const film = useMemo(() => filmOf(readFilm(view, layers)), [view, layers])
  const shot = film?.shots.find(({ id }) => id === slide)
  if (film === null || shot === undefined) return null
  return <ShotPicture {...drawer} film={film} shot={shot} width={width} height={heightOf(film, width)} at={0.6} />
}

const heightOf = ({ shape }: AnyFilm, width: number) => Math.round(width / ratios[shape])

const noPicture = () => undefined

export function FilmAira({
  client,
  deck,
  wide,
  editingRuns,
  player,
  redraws,
  layers,
  photos,
  remote,
  target,
  hasShots,
  slides,
  start,
  compact,
  shown,
  starting,
  onNow,
  onAdd,
  onSlide,
  onWorking,
  onFinishedAway,
}: {
  readonly client: EditorClient
  readonly deck: string
  readonly wide: FilmRead["wide"]
  readonly editingRuns: EditingRuns
  readonly player: OpenFilm | null
  readonly redraws: number
  readonly layers: ReadLayers | null
  readonly photos: FilmPhotos
  readonly remote: RefObject<AiraRemote | null>
  readonly target: AiraTarget | undefined
  readonly hasShots: boolean
  readonly slides: readonly doom.NodeId[]
  readonly start: EditorStart
  readonly compact: boolean
  readonly shown: boolean
  readonly starting: boolean
  readonly onNow: (now: AiraNow) => void
  readonly onAdd: (files: readonly File[]) => void
  readonly onSlide: (slide: doom.NodeId) => void
  readonly onWorking: (working: boolean) => void
  readonly onFinishedAway: () => void
}) {
  const drawer = useMemo(() => ({ drawer: { player, redraws }, layers }), [player, redraws, layers])
  const chosen = target?.slides
  const read = useCallback((view: doom.Doom) => filmSuggestions(view, chosen ?? []), [chosen])
  const suggestions = useDoomSlice(client, read, sameSuggestions)
  const coming = photos.busy
  const brought = {
    take: onAdd,
    record: photos.record,
    coming,
    tray: (onRemoved: (files: readonly File[]) => void) => (
      <FilmTray deck={deck} wide={wide} photos={photos} onRemoved={onRemoved} />
    ),
  }
  return (
    <Drawer value={drawer}>
      <div className={shown ? "contents" : "hidden"}>
        <ResizablePanel panel="agent" compact={compact} whole={starting}>
          <AiraDeckPanel
            deck={client}
            editingRuns={editingRuns}
            Slide={ShotThumb}
            target={hasShots ? target : undefined}
            hasSlides={hasShots}
            assetUrl={noPicture}
            slides={slides}
            onSlide={onSlide}
            onWorking={onWorking}
            onFinishedAway={onFinishedAway}
            remote={remote}
            suggestions={suggestions}
            photos={brought}
            opening={starting ? filmCopy.start.opening : undefined}
            onNow={onNow}
            {...(start.aira === undefined ? {} : { start: start.aira })}
          />
        </ResizablePanel>
      </div>
    </Drawer>
  )
}
