import type * as doom from "@airdesign/doom"
import { type FigurePose, type LiveFigure, dragged, liveFigure, stepped } from "@/editing/figure-turn"
import { type EditorClient, writeTurn } from "../deck-session/index"

export type Turning = {
  readonly kind: "turn"
  readonly block: doom.NodeId
  readonly x: number
  readonly y: number
  readonly live: LiveFigure
  pose: FigurePose
  moved: boolean
}

export function startTurn(
  root: ParentNode,
  view: doom.Doom,
  block: doom.NodeId,
  at: { readonly x: number; readonly y: number },
): Turning | null {
  const live = liveFigure(root, view, block)
  return live === undefined ? null : { kind: "turn", block, ...at, live, pose: live.start, moved: false }
}

export function turnTo(turning: Turning, at: { readonly x: number; readonly y: number }): void {
  turning.moved = true
  turning.pose = dragged(turning.live.start, at.x - turning.x, at.y - turning.y)
  turning.live.draw(turning.pose, true)
}

export function turnBy(turning: Turning, key: string): void {
  turning.moved = true
  turning.pose = stepped(turning.pose, key)
  turning.live.draw(turning.pose)
}

export function endTurn(turning: Turning, client: EditorClient, commit: boolean): void {
  if (commit && turning.moved) writeTurn(client, turning.block, turning.pose, turning.live)
  else turning.live.end()
}
