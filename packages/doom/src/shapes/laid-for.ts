import type { Doom, FilmShape, NodeId, Props } from "../model/index.js"
import { descendantsOf, isLive, propOf, slidesOf } from "../model/index.js"
import { shapesIn } from "./film-shape.js"

export const laidFor = (view: Doom, shot: NodeId, shape: FilmShape) =>
  propOf(view.nodes.get(shot), "timing")?.shapes?.[shape]?.camera !== undefined ||
  descendantsOf(view, shot).some(({ id }) => propOf(view.nodes.get(id), "motion")?.shapes?.[shape] !== undefined)

const otherShape = 1.25
const ratio = ({ w, h }: Pick<Props["box"], "w" | "h">) => (h === 0 ? 1 : w / h)

export function barsIn(view: Doom, seen: Doom, shot: NodeId): readonly NodeId[] {
  return descendantsOf(seen, shot).flatMap((node) => {
    const [was, now] = [propOf(view.nodes.get(node.id), "box"), propOf(node, "box")]
    const whole = propOf(node, "fills")?.some((fill) => fill.kind === "image" && fill.fit === "fit")
    if (was === undefined || now === undefined || whole !== true || propOf(node, "hidden") === true) return []
    const by = ratio(now) / ratio(was)
    return Math.max(by, 1 / by) > otherShape ? [node.id] : []
  })
}

const looksAt = (view: Doom, id: NodeId, shape: FilmShape) =>
  (propOf(view.nodes.get(id), "timing")?.shapes?.[shape]?.camera ?? []).flatMap(({ see, also = [] }) =>
    see === undefined ? [] : [see, ...also],
  )

export const lostSights = (was: Doom, now: Doom): readonly FilmShape[] =>
  shapesIn(now).filter((shape) =>
    slidesOf(now).some(({ id }) =>
      looksAt(now, id, shape).some((layer) => isLive(was.nodes.get(layer)) && !isLive(now.nodes.get(layer))),
    ),
  )
