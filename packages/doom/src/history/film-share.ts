import {
  castsOf,
  childrenOf,
  deckNode,
  descendantsOf,
  type Doom,
  type Film,
  materialsOf,
  type Node,
  type NodeId,
  onDeck,
  propOf,
  recast,
  type Shot,
  slidesOf,
  tracksOf,
} from "../model/index.js"
import { shotOf } from "./film-rules.js"

export type Playing = { readonly slides: ReadonlySet<NodeId>; readonly casts: ReadonlySet<string> }

export type SharedFilm = { readonly film: Film | undefined; readonly shot: (shot: Shot) => Shot }

const filmOf = (view: Doom) => propOf(deckNode(view), "film")

const withoutLine = ({ line: _line, ...word }: Shot["word"]): Shot["word"] => word

export const playedTake = ({ takes: _takes, ...shot }: Shot): Shot => ({
  ...shot,
  word: shot.word.place === "none" ? { ...withoutLine(shot.word), text: "" } : shot.word,
  actors: shot.actors.map((actor) =>
    actor.clone.how === "word" ? actor : { ...actor, clone: { ...actor.clone, word: "" } },
  ),
})

const castAnywhere = (view: Doom): ReadonlySet<string> =>
  new Set(
    slidesOf(view)
      .flatMap((slide) => descendantsOf(view, slide.id))
      .flatMap((node) => shotOf(node) ?? [])
      .flatMap(castsOf),
  )

function drawnOn(view: Doom, slide: NodeId): readonly Node[] {
  const waiting = [...childrenOf(view, slide)]
  const drawn: Node[] = []
  for (let node = waiting.pop(); node !== undefined; node = waiting.pop()) {
    if (propOf(node, "hidden") === true) continue
    drawn.push(node)
    waiting.push(...childrenOf(view, node.id))
  }
  return drawn
}

export function playing(view: Doom): Playing {
  const materials = new Map(materialsOf(filmOf(view)))
  const shown = new Map(
    slidesOf(view).flatMap((slide) => (propOf(slide, "hidden") === true ? [] : [[slide.id, slide]])),
  )
  const slides = new Set<NodeId>()
  const casts = new Set<string>()
  const waiting = [...shown.values()].filter((slide) => propOf(slide, "skipped") !== true).map(({ id }) => id)
  for (let slide = waiting.pop(); slide !== undefined; slide = waiting.pop()) {
    if (slides.has(slide)) continue
    slides.add(slide)
    for (const node of drawnOn(view, slide)) {
      const shot = shotOf(node)
      for (const cast of shot === undefined ? [] : castsOf(playedTake(shot))) {
        casts.add(cast)
        const from = materials.get(cast)?.from
        if (from !== undefined && "shot" in from && shown.has(from.shot)) waiting.push(from.shot)
      }
    }
  }
  return { slides, casts }
}

const onlyDefined = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, each]) => each !== undefined)) as T

export function sharedFilm(
  view: Doom,
  { only, files = true }: { readonly only?: Playing; readonly files?: boolean } = {},
): SharedFilm {
  const film = filmOf(view)
  const stands = (slide: NodeId) => only?.slides.has(slide) ?? onDeck(view.nodes, slide)
  const casts = only?.casts ?? castAnywhere(view)
  const materials = materialsOf(film).filter(
    ([id, { from }]) => casts.has(id) && ("shot" in from ? stands(from.shot) : files),
  )
  const tracks = tracksOf(film).filter(([, { shot }]) => files && (shot === undefined || stands(shot)))
  const entries = [
    ...Object.entries(film ?? {}).filter(([entry]) => !/^(material|track)\./.test(entry)),
    ...materials.map(([, material], at) => {
      const bare = files ? {} : { made: undefined, face: undefined, sides: undefined, peel: undefined }
      const name = `Material ${String(at + 1)}`
      return [`material.${String(at + 1)}`, onlyDefined({ ...material, name, credit: undefined, ...bare })]
    }),
    ...tracks.map(([, track], at) => [`track.${String(at + 1)}`, onlyDefined({ ...track, name: undefined })]),
  ]
  const names = new Map(materials.map(([id], at) => [id, String(at + 1)]))
  const cast = (shot: Shot): ReadonlyMap<string, string> =>
    new Map(castsOf(shot).map((id) => [id, names.get(id) ?? "gone"]))
  return {
    film: entries.length === 0 ? undefined : (Object.fromEntries(entries) as Film),
    shot: (shot) => recast(shot, cast(shot)),
  }
}
