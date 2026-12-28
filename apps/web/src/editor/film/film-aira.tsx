import type * as doom from "@airdesign/doom"
import type { OpenFilm } from "@airdesign/film"
import { createContext, type RefObject, useCallback, useContext, useEffect, useMemo, useRef } from "react"
import { AiraDeckPanel, type SlidePicture } from "@/aira/aira-deck-panel"
import type { AiraNow, AiraReach, AiraRemote } from "@/aira/aira-remote"
import type { AiraTarget } from "@/aira/aira-target"
import { filmCopy } from "@/copy/film-copy"
import { useDoomSlice } from "@/lib/doom-slice"
import type { EditorClient } from "../deck-session/index"
import { type EditorStart, ResizablePanel } from "../shell/index"
import { broughtTo } from "./film-tray"
import { type AnyFilm, filmOf, type FilmRead, type ReadLayers, readFilm } from "@/film-read/read-film"
import { handLog } from "./hand-log"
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
  pointing,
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
  readonly pointing: AiraReach["pointing"]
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
  const things = target?.layers.length
  const read = useCallback((view: doom.Doom) => filmSuggestions(view, chosen ?? [], things), [chosen, things])
  const suggestions = useDoomSlice(client, read, sameSuggestions)
  const hands = useRef<ReturnType<typeof handLog>>(undefined)
  useEffect(() => {
    hands.current = handLog(client)
    return hands.current.close
  }, [client])
  const byHand = useMemo(() => ({ say: () => hands.current?.say(), heard: () => hands.current?.heard() }), [])
  return (
    <Drawer value={drawer}>
      <div className={shown ? "contents" : "hidden"}>
        <ResizablePanel panel="agent" compact={compact} whole={starting}>
          <AiraDeckPanel
            deck={client}
            editingRuns={editingRuns}
            Slide={ShotThumb}
            target={hasShots ? target : undefined}
            pointing={pointing}
            byHand={byHand}
            hasSlides={hasShots}
            assetUrl={noPicture}
            slides={slides}
            onSlide={onSlide}
            onWorking={onWorking}
            onFinishedAway={onFinishedAway}
            remote={remote}
            suggestions={suggestions}
            photos={broughtTo(deck, wide, photos, onAdd)}
            opening={starting ? filmCopy.start.opening : undefined}
            onNow={onNow}
            {...(start.aira === undefined ? {} : { start: start.aira })}
          />
        </ResizablePanel>
      </div>
    </Drawer>
  )
}
