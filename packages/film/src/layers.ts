import type { Doom, NodeId, Resolved } from "@airdesign/doom"
import { directedOf, ringsIn } from "./flat/see/staged.js"
import type { FlatShot } from "./flat/shot.js"
import { type Directed, type Plan, planOf } from "./flat/plan/plan.js"

export { filmPicture } from "./film-picture.js"
export { momentIn } from "./flat/moment.js"

export type LayersRead = {
  readonly directed: Directed
  readonly shot: FlatShot
  readonly spans: Plan["spans"]
  readonly looks: Plan["looks"]
  readonly rings: boolean
}

export function layersShot(
  fold: Doom,
  slide: NodeId,
  layers: readonly Resolved[],
  before?: Pick<LayersRead, "directed">,
  closing = false,
): LayersRead | undefined {
  const directed = directedOf(fold, slide, layers)
  if (directed === undefined) return undefined
  const { shot, spans, looks } = planOf(directed, before?.directed, closing)
  return { directed, shot, spans, looks, rings: ringsIn(directed) }
}
