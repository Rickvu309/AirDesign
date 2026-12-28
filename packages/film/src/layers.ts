import type { Doom, NodeId, Resolved } from "@airdesign/doom"
import { directedOf, ringsIn } from "./flat/see/staged.js"
import type { FlatShot } from "./flat/shot.js"
import { type Directed, planOf } from "./flat/plan/plan.js"

export { filmPicture } from "./film-picture.js"
export { momentIn } from "./flat/moment.js"

export type LayersRead = { readonly directed: Directed; readonly shot: FlatShot; readonly rings: boolean }

export function layersShot(
  fold: Doom,
  slide: NodeId,
  layers: readonly Resolved[],
  before?: Pick<LayersRead, "directed">,
  closing = false,
): LayersRead | undefined {
  const directed = directedOf(fold, slide, layers)
  return directed && { directed, shot: planOf(directed, before?.directed, closing).shot, rings: ringsIn(directed) }
}
