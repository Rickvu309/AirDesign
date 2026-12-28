import * as doom from "@airdesign/doom"
import { after, type CutsOf, filmEdit, lastOf } from "./film-edit"
import { scaleAround } from "./shape-scale"

export const keptWrites = ({ motion, timing }: Extract<ReturnType<typeof doom.keptIn>, { motion: unknown }>) => [
  ...[...motion].map(([node, value]): doom.Write => ({ node, prop: "motion", value })),
  ...[...timing].map(([node, value]): doom.Write => ({ node, prop: "timing", value })),
]

type Box = doom.Props["box"]
type Place = {
  readonly slide: doom.NodeId | undefined
  readonly was: Box
  readonly now: Box
  readonly out: "deleted" | "hidden" | null
}
export type Changed = ReadonlyMap<doom.NodeId, Place>

const boxOf = (view: doom.Doom, id: doom.NodeId) => doom.propOf(view.nodes.get(id), "box")
const isHidden = (view: doom.Doom, id: doom.NodeId) => doom.propOf(view.nodes.get(id), "hidden") === true
const tidy = (value: number) => Math.round(value * 1000) / 1000

const placing: ReadonlySet<doom.Write["prop"]> = new Set(["box", "hidden", "parent", "geometry", "radius", "layout"])
const places = (writes: readonly doom.Write[]) => writes.some(({ prop }) => placing.has(prop))

const rewords = (was: doom.Doom, { node, prop, value }: doom.Write) =>
  prop === "text" && (value as doom.Text | null)?.chars !== doom.propOf(was.nodes.get(node), "text")?.chars

export function changedBy(was: doom.Doom, now: doom.Doom, writes: readonly doom.Write[]): Changed | null {
  if (!places(writes) || writes.some((write) => write.prop === "geometry" || rewords(was, write))) return null
  const all = writes.flatMap(({ node, prop, value }) => {
    const [before, later] = [boxOf(was, node), boxOf(now, node)]
    if (before === undefined || later === undefined) return []
    const out = prop === "parent" && value === null ? "deleted" : prop === "hidden" && value === true ? "hidden" : null
    if (out === null && prop !== "box") return []
    return [[node, { slide: doom.slideOf(was, node), was: before, now: later, out }] as const]
  })
  return all.length === 0 ? null : new Map(all)
}

export function joinedTo(last: Changed | null, next: Changed | null): Changed | null {
  if (last === null || next === null || last.size !== next.size) return next
  const onward = [...next].every(([id, { was }]) => doom.sameValue(last.get(id)?.now, was))
  if (!onward) return next
  const both = [...next].map(([id, place]) => [id, { ...place, was: last.get(id)!.was }] as const)
  return both.every(([, { was, now, out }]) => out === null && doom.sameValue(was, now)) ? null : new Map(both)
}

export const stillStands = (seen: doom.Doom, changed: Changed) =>
  [...changed].every(
    ([id, { now, out }]) => doom.sameValue(boxOf(seen, id), now) && isHidden(seen, id) === (out !== null),
  )

export const takenOut = (changed: Changed) => [...changed.values()].some(({ out }) => out !== null)

function movedBy(box: Box, { was, now }: Place, by: number): Box {
  const [w, h] = [was.w === 0 ? 1 : now.w / was.w, was.h === 0 ? 1 : now.h / was.h]
  const [x, y] = [now.x + now.w / 2 - was.x - was.w / 2, now.y + now.h / 2 - was.y - was.h / 2]
  const across = now.w === was.w || was.w === 0 ? by : box.w / was.w
  const down = now.h === was.h || was.h === 0 ? by : box.h / was.h
  const [cos, sin] = [Math.cos((was.rotation * Math.PI) / 180), Math.sin((was.rotation * Math.PI) / 180)]
  const [along, below] = [(x * cos + y * sin) * across, (y * cos - x * sin) * down]
  const [wide, tall] = [box.w * w, box.h * h]
  return {
    ...box,
    x: tidy(box.x + box.w / 2 + along * cos - below * sin - wide / 2),
    y: tidy(box.y + box.h / 2 + along * sin + below * cos - tall / 2),
    w: tidy(wide),
    h: tidy(tall),
    rotation: tidy(box.rotation + now.rotation - was.rotation),
  }
}

export function inEveryShape(
  view: doom.Doom,
  shape: doom.FilmShape,
  changed: Changed,
  cutsOf: CutsOf,
): readonly doom.Write[] | null {
  const ids = [...changed.keys()]
  const made = doom.shapeOf(doom.deckOf(view).size)
  const [{ out }] = [...changed.values()] as [Place]
  if (out === "deleted")
    return filmEdit(
      view,
      ids.map((node) => ({ node, prop: "parent", value: null })),
      cutsOf,
    )
  const moved = (seen: doom.Doom, other: doom.FilmShape, all: readonly doom.NodeId[]) =>
    all.flatMap((node): doom.Write[] => {
      if (out === "hidden") return [{ node, prop: "hidden", value: true }]
      const box = boxOf(seen, node)
      const by = scaleAround(view, node, other) / scaleAround(view, node, shape)
      return box === undefined ? [] : [{ node, prop: "box", value: movedBy(box, changed.get(node)!, by) }]
    })
  const writes = [...filmEdit(view, moved(view, made, ids), cutsOf)]
  let next = after(view, writes, "made")
  for (const other of doom.shapesIn(view)) {
    const seen = doom.inShape(view, other)
    const own = ids.filter((id) => {
      const held = doom.propOf(view.nodes.get(id), "motion")?.shapes?.[other]
      return (out === null ? held?.box : held?.hidden) !== undefined
    })
    if (other !== shape && own.length === 0) continue
    const kept = doom.keptIn(next, other, other === shape ? seen : after(seen, moved(seen, other, own), "there"))
    if ("why" in kept) return null
    const more = keptWrites(kept)
    writes.push(...more)
    next = after(next, more, other)
  }
  return lastOf(writes)
}
