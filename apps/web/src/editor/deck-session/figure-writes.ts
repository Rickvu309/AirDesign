import * as doom from "@airdesign/doom"
import { BlockPropertyError, rebuildOf } from "@airdesign/taste"
import { designCopy } from "@/copy/design-copy"
import { type FigurePose, poseProps } from "@/editing/figure-turn"
import { intentWrites } from "./editor-intents"
import { tellRefusal } from "./refusal-told"

export function figureWrites(view: doom.Doom, mint: () => doom.NodeId, block: doom.NodeId, pose: FigurePose) {
  const node = view.nodes.get(block)
  const origin = doom.propOf(node, "origin")
  const box = doom.propOf(node, "box")
  if (origin === undefined || box === undefined) return null
  try {
    const { base, next } = rebuildOf(origin, poseProps(pose), { ...doom.deckOf(view), room: { w: box.w, h: box.h } })
    return intentWrites(view, [{ op: "rebuild", target: block, base, next }], { mint })
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    tellRefusal(designCopy.figureRefused)
    return null
  }
}
