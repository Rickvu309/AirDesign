import * as doom from "@airdesign/doom"
import type { EditorClient } from "../deck-session/index"
import { after, type CutsOf, filmEdit, type Hand, lastOf, sightKept, turnsOf } from "./film-edit"
import { charsOf, type Typed, typedFrom } from "./film-words"
import { type Changed, changedBy, keptWrites, places } from "./shape-change"
import { scaleOf } from "./shape-scale"
import { wordsBack } from "./shape-words"
import { readFilm, type ReadLayers } from "@/film-read/read-film"

const ownInShape: ReadonlySet<doom.Write["prop"]> = new Set(["box", "hidden", "radius", "geometry", "layout"])

type Wish = { readonly writes: readonly doom.Write[]; readonly typed: Typed | null }
type Made = { readonly writes: readonly doom.Write[] | null; readonly refused: boolean }

const textIn = (view: doom.Doom, id: doom.NodeId) => doom.propOf(view.nodes.get(id), "text")

const stays = (view: doom.Doom, { node, prop, value }: doom.Write) =>
  prop === "parent" && value !== null && doom.sameValue(doom.propOf(view.nodes.get(node), "parent"), value)
const reachesAll = ({ prop, value }: doom.Write) => prop === "sizing" || (prop === "parent" && value !== null)

function shapeWrites(view: doom.Doom, { writes: all, typed }: Wish, shape: doom.FilmShape, cutsOf: CutsOf): Made {
  const writes = all.filter((write) => !stays(view, write))
  if (writes.some(reachesAll)) return { writes: null, refused: true }
  const seen = doom.inShape(view, shape)
  const gone = new Set(writes.flatMap(({ node, prop, value }) => (prop === "parent" && value === null ? [node] : [])))
  const kept = gone.size === 0 ? writes : writes.filter(({ node, prop }) => gone.has(node) && prop === "parent")
  const reworded = new Set<doom.Write>()
  const [here, everywhere]: [doom.Write[], doom.Write[]] = [[], []]
  for (const write of kept) {
    const { node, prop, value } = write
    if (prop === "text") {
      const [was, own] = [textIn(seen, node), textIn(view, node)]
      const turned = typed?.said.node === node && typed.said.move !== undefined
      if (value === null || was === undefined || own === undefined || turned) {
        everywhere.push(write)
        continue
      }
      const text = wordsBack(own, was, value as doom.Text, scaleOf(view, node, shape))
      if (!doom.sameValue(text, own)) {
        everywhere.push({ ...write, value: text })
        reworded.add(write)
      }
      here.push(write)
    } else if (gone.has(node) && typed?.said.node !== node) here.push({ node, prop: "hidden", value: true })
    else if (ownInShape.has(prop)) here.push(write)
    else everywhere.push(write)
  }
  const shared = everywhere.length === 0 ? [] : filmEdit(view, everywhere, cutsOf, typed)
  if (here.length === 0) return { writes: shared, refused: false }
  const next = after(view, shared, "everywhere")
  const shown = doom.inShape(next, shape)
  const keptWith = (own: readonly doom.Write[]) =>
    doom.keptIn(next, shape, after(shown, [...own, ...sightKept(shown, own, cutsOf(shown), cutsOf)], "here"))
  const whole = keptWith(here)
  if (!("why" in whole)) return { writes: lastOf([...shared, ...keptWrites(whole)]), refused: false }
  const rest = here.filter((write) => !reworded.has(write))
  if (rest.length === here.length) return { writes: null, refused: true }
  const some = keptWith(rest)
  return { writes: "why" in some ? shared : lastOf([...shared, ...keptWrites(some)]), refused: true }
}

export function byHandIn(
  client: EditorClient,
  layers: ReadLayers | null,
  { shape, seen }: { readonly shape: doom.FilmShape; readonly seen: (view: doom.Doom) => doom.Doom },
  { refuse, onChange }: { readonly refuse: () => void; readonly onChange: (changed: Changed | null) => void },
): Hand {
  const cutsOf: CutsOf = (view) => readFilm(view, layers).cuts
  let typed: Typed | null = null
  const turns = turnsOf(client)
  return {
    ...client,
    view: () => seen(client.view()),
    turn: turns.turn,
    typing: (said, turn) => {
      turns.follow(turn)
      const view = client.view()
      typed = said === null ? null : typedFrom(view, cutsOf(view), said)
    },
    push: (writes, options) => {
      if (writes.length === 0) return client.push([])
      const was = client.view()
      const made = shapeWrites(was, { writes, typed }, shape, cutsOf)
      if (made.refused) refuse()
      if (made.writes === null) return { ok: false, refused: { refused: "shape" } }
      const done = client.push(made.writes, options?.step === undefined ? {} : { step: options.step })
      if (done.ok && typed !== null) typed = { ...typed, last: charsOf(client.view(), typed.said) ?? "" }
      if (done.ok && places(writes)) onChange(changedBy(seen(was), seen(client.view()), writes))
      return done
    },
  }
}
