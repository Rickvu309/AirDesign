import { type Doom, type NodeId, type Resolved, parentOf, propOf } from "@airdesign/doom"

import { type LineProblem, lineProblems } from "../line-problems.js"
import { blockDefinitions } from "./index.js"

function checksLines(fold: Doom, node: NodeId): boolean {
  for (let at: NodeId | undefined = node; at !== undefined;) {
    const layer = fold.nodes.get(at)
    const origin = propOf(layer, "origin")
    if (origin !== undefined) return blockDefinitions.get(origin.block)?.checkLines === true
    at = parentOf(layer)?.id
  }
  return false
}

export function slideLineProblems(fold: Doom, layers: readonly Resolved[]): readonly LineProblem[] {
  return lineProblems(fold, layers).filter(
    (problem) => problem.code !== "line-behind-box" || checksLines(fold, problem.node),
  )
}
