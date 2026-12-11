import { type Doom, type Props, type Theme, type TreeNode, doomFromTree, propOf, TreeRefused } from "@airdesign/doom"

import { BlockPropertyError, fixedFacts, layersHeld, wholeDrawing } from "../tree/index.js"

const undrawable =
  "these values cannot be drawn. If a figure, a running total or the axis around them passes ±1e15, use a larger unit, such as trillions, and name it in the subtitle. Give each series at least one value, and parts that add to more than zero"

export class UndrawableError extends BlockPropertyError {}

export function laidSteps(fold: Doom): number {
  let chars = 0
  for (const node of fold.nodes.values()) chars += propOf(node, "text")?.chars.length ?? 0
  return fold.nodes.size + chars * fixedFacts.measureCharSteps
}

function largestNumber(value: unknown): number {
  if (typeof value === "number") return Math.abs(value)
  if (Array.isArray(value)) return Math.max(0, ...value.map(largestNumber))
  if (typeof value === "object" && value !== null) return Math.max(0, ...Object.values(value).map(largestNumber))
  return 0
}

function largestField(props: Props["origin"]["props"] = {}): string {
  const numbered = Object.entries(props).filter(([, value]) => largestNumber(value) > 0)
  const [field = "props"] = numbered.toSorted(([, a], [, b]) => largestNumber(b) - largestNumber(a))[0] ?? []
  return field
}

function layersIn(tree: TreeNode): number {
  let layers = 0
  const most = layersHeld()
  const pending = [tree]
  for (let node = pending.pop(); node !== undefined && layers <= most; node = pending.pop()) {
    layers += 1
    pending.push(...(node.children ?? []))
  }
  return layers
}

export function laidOut(block: string, tree: TreeNode, deck: { readonly theme: Theme; readonly size: Props["size"] }) {
  wholeDrawing(layersIn(tree))
  try {
    return doomFromTree({ ...deck, slides: [{ name: "Room", children: [tree] }] })
  } catch (error) {
    if (!(error instanceof TreeRefused)) throw error
    const origin = (tree.props as { readonly origin?: Props["origin"] } | undefined)?.origin
    throw new UndrawableError(largestField(origin?.props), `${block}: ${undrawable}`)
  }
}
