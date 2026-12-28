import * as doom from "@airdesign/doom"
import { type RefObject, useCallback, useState, useSyncExternalStore } from "react"
import type { AiraRemote } from "@/aira/aira-remote"
import type { AiraMoment, AiraTarget } from "@/aira/aira-target"
import { airaFileCopy } from "@/copy/aira-copy"
import { filmCopy } from "@/copy/film-copy"
import type { AnyFilm } from "@/film-read/read-film"
import { placeAt } from "@/film-watch/film-time"
import type { FilmPlayer } from "@/film-watch/use-film-player"
import { useDoomSlice } from "@/lib/doom-slice"
import type { EditorClient } from "../deck-session/index"
import { type Standing, thingName } from "../film-touch/index"

type About = { readonly slide: doom.NodeId; readonly layers: readonly doom.NodeId[] }

const allThere: Standing = { left: [], named: null }
const hundredths = (value: number) => Math.round(value * 100) / 100

export function useFilmTarget({
  client,
  slides,
  here,
  things,
  film,
  player: { frame, playing },
  remote,
  onSent,
}: {
  readonly client: EditorClient
  readonly slides: readonly doom.NodeId[]
  readonly here: doom.NodeId | undefined
  readonly things: readonly doom.NodeId[]
  readonly film: AnyFilm | null
  readonly player: Pick<FilmPlayer, "frame" | "playing">
  readonly remote: RefObject<AiraRemote | null>
  readonly onSent: () => void
}) {
  const [about, setAbout] = useState<About | null>(null)
  const [standing, setStanding] = useState(allThere)
  const running = useSyncExternalStore(playing.subscribe, playing.get)
  const targetOf = useCallback(
    (view: doom.Doom): AiraTarget | undefined => {
      if (about === null || !slides.includes(about.slide) || (about.slide !== here && !running)) return undefined
      const { slide } = about
      const layers = about.layers.filter((id) => doom.slideOf(view, id) === slide && !standing.left.includes(id))
      const [first] = layers
      if (first === undefined && about.layers.length > 0) return undefined
      if (first === undefined)
        return {
          label: airaFileCopy[doom.deckProduct(view)].targetSlide(slides.indexOf(slide) + 1),
          slides: [slide],
          layers: [],
        }
      const name = standing.named?.id === first ? standing.named.name : thingName(view, first)
      return { label: filmCopy.touch.asked(name, layers.length - 1), slides: [slide], layers }
    },
    [about, standing, here, running, slides],
  )
  const target = useDoomSlice(client, targetOf, doom.sameValue)
  return {
    target,
    pointing: {
      drop: () => setAbout(null),
      sent: () => {
        setAbout(null)
        onSent()
      },
      moment: ({ slides: [slide] }: AiraTarget): AiraMoment | undefined => {
        if (film === null) return undefined
        const { shot, beats } = placeAt(film, frame.get())
        return shot === slide ? { second: hundredths(frame.get() / film.fps), beat: hundredths(beats) } : undefined
      },
    },
    onStanding: setStanding,
    onChosen: (slide: doom.NodeId, chosen: readonly doom.NodeId[]) =>
      setAbout((held) => {
        if (chosen.length === 0) return null
        const fresh = slide !== here || chosen.some((id) => !things.includes(id))
        return fresh || held !== null ? { slide, layers: chosen } : null
      }),
    ask: (slide?: doom.NodeId) => {
      if (slide !== undefined) setAbout({ slide, layers: [] })
      else if (here !== undefined) setAbout({ slide: here, layers: things })
      remote.current?.focus()
    },
  }
}
