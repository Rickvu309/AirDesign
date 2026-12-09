import { type Props, type Theme, type TreeNode, doomFromTree, TreeRefused } from "@airdesign/doom"

import { BlockPropertyError } from "../tree/index.js"

const undrawable =
  "these values cannot be drawn. If a figure, a running total or the axis around them passes ±1e15, use a larger unit, such as trillions, and name it in the subtitle. Give each series at least one value, and parts that add to more than zero"

export class UndrawableError extends BlockPropertyError {}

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

export function laidOut(block: string, tree: TreeNode, deck: { readonly theme: Theme; readonly size: Props["size"] }) {
  try {
    return doomFromTree({ ...deck, slides: [{ name: "Room", children: [tree] }] })
  } catch (error) {
    if (!(error instanceof TreeRefused)) throw error
    const origin = (tree.props as { readonly origin?: Props["origin"] } | undefined)?.origin
    throw new UndrawableError(largestField(origin?.props), `${block}: ${undrawable}`)
  }
}
