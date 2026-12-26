import type * as doom from "@airdesign/doom"
import type { Film, OpenFilm } from "@airdesign/film"
import { createContext, type RefObject, useContext, useMemo } from "react"
import { AiraDeckPanel, type SlidePicture } from "@/aira/aira-deck-panel"
import type { AiraRemote } from "@/aira/aira-remote"
import type { AiraTarget } from "@/aira/aira-target"
import { filmCopy } from "@/copy/film-copy"
import type { EditorClient } from "../deck-session/index"
import { type EditorStart, ResizablePanel } from "../shell/index"
import { filmOf, readFilm } from "./read-film"
import { ratios, ShotPicture } from "./shot-pictures"
import type { FilmPhotos } from "./use-film-photos"
import type { EditingRuns } from "@/editing/use-editing-now"

const Drawer = createContext<{ readonly player: OpenFilm | null; readonly redraws: number }>({
  player: null,
  redraws: 0,
})

const ShotThumb: SlidePicture = function ShotThumb({ view, slide, width }) {
  const drawer = useContext(Drawer)
  const film = useMemo(() => filmOf(readFilm(view)), [view])
  const shot = film?.shots.find(({ id }) => id === slide)
  if (film === null || shot === undefined) return null
  return <ShotPicture {...drawer} film={film} shot={shot} width={width} height={heightOf(film, width)} at={0.6} />
}

const heightOf = ({ shape }: Film, width: number) => Math.round(width / ratios[shape])

const noPicture = () => undefined

export function FilmAira({
  client,
  editingRuns,
  player,
  redraws,
  photos,
  remote,
  target,
  hasShots,
  slides,
  start,
  compact,
  shown,
  onAdd,
  onSlide,
  onWorking,
  onFinishedAway,
}: {
  readonly client: EditorClient
  readonly editingRuns: EditingRuns
  readonly player: OpenFilm | null
  readonly redraws: number
  readonly photos: FilmPhotos
  readonly remote: RefObject<AiraRemote | null>
  readonly target: AiraTarget | undefined
  readonly hasShots: boolean
  readonly slides: readonly doom.NodeId[]
  readonly start: EditorStart
  readonly compact: boolean
  readonly shown: boolean
  readonly onAdd: (files: readonly File[]) => void
  readonly onSlide: (slide: doom.NodeId) => void
  readonly onWorking: (working: boolean) => void
  readonly onFinishedAway: () => void
}) {
  const drawer = useMemo(() => ({ player, redraws }), [player, redraws])
  const coming = photos.busy
  const brought = useMemo(() => ({ take: onAdd, coming }), [onAdd, coming])
  const brief = photos.any && !hasShots
  const starter = useMemo(
    () =>
      brief ? { label: filmCopy.start.brief, onPick: () => remote.current?.begin(filmCopy.start.brief) } : undefined,
    [brief, remote],
  )
  return (
    <Drawer value={drawer}>
      <div className={shown ? "contents" : "hidden"}>
        <ResizablePanel panel="agent" compact={compact}>
          <AiraDeckPanel
            deck={client}
            editingRuns={editingRuns}
            Slide={ShotThumb}
            target={target}
            hasSlides={hasShots}
            assetUrl={noPicture}
            slides={slides}
            onSlide={onSlide}
            onWorking={onWorking}
            onFinishedAway={onFinishedAway}
            remote={remote}
            starter={starter}
            photos={brought}
            {...(start.aira === undefined ? {} : { start: start.aira })}
          />
        </ResizablePanel>
      </div>
    </Drawer>
  )
}
