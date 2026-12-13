import * as doom from "@airdesign/doom"
import { BlockPropertyError, rebuildOf } from "@airdesign/taste"
import { designCopy } from "@/copy/design-copy"
import { type FigurePose, type LiveFigure, afterPaint, poseProps } from "@/editing/figure-turn"
import { intentWrites } from "./editor-intents"
import { tellRefusal } from "./refusal-told"
import type { EditorClient } from "./use-deck"

export function figureWrites(view: doom.Doom, mint: () => doom.NodeId, block: doom.NodeId, pose: FigurePose) {
  const node = view.nodes.get(block)
  const origin = doom.propOf(node, "origin")
  const box = doom.propOf(node, "box")
  if (origin === undefined || box === undefined) return null
  try {
    const { base, next } = rebuildOf(origin, poseProps(pose, origin.props), {
      ...doom.deckOf(view),
      room: { w: box.w, h: box.h },
    })
    return intentWrites(view, [{ op: "rebuild", target: block, base, next }], { mint })
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    tellRefusal(designCopy.figureRefused)
    return null
  }
}

export function writeTurn(client: EditorClient, block: doom.NodeId, pose: FigurePose, live: LiveFigure | null) {
  live?.draw(pose)
  const made = figureWrites(client.view(), client.mint, block, pose)
  if (made !== null) client.push(made.writes)
  if (live !== null) afterPaint(live.end)
}
