import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"
import { blockHolding } from "./block-holding.js"
import type { Finding } from "./problem-words.js"

export function isMonoFont(fold: doom.Doom, font: string): boolean {
  const { theme, size, values } = doom.deckOf(fold)
  return doom.familyOf(font) === variablesOf(theme, size, values)["font.mono"]
}

const drawnByBlock = (fold: doom.Doom, node: doom.NodeId) => {
  const held = fold.nodes.get(node)
  return held !== undefined && blockHolding(fold, held) !== undefined
}

export const spoken = (fold: doom.Doom, problem: Finding): boolean =>
  problem.code === "off-palette"
    ? !drawnByBlock(fold, problem.node)
    : problem.code !== "off-font" || !(isMonoFont(fold, problem.font) || drawnByBlock(fold, problem.node))
