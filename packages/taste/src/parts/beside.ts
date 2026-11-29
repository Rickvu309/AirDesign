import { choice } from "../block-props.js"

export const sides = ["left", "right", "above", "below", "inside"] as const
export type Side = (typeof sides)[number]
export const side = (fallback: Side) => choice(sides, fallback)

const placements = {
  left: { align: "right", anchor: "center-right", padded: "r" },
  right: { align: "left", anchor: "center-left", padded: "l" },
  above: { align: "center", anchor: "bottom-center", padded: "b" },
  below: { align: "center", anchor: "top-center", padded: "t" },
  inside: { align: "center", anchor: "center-center", padded: undefined },
} as const

export function beside(where: Side, gap: string) {
  const { align, anchor, padded } = placements[where]
  return {
    align,
    plot: { align: anchor },
    padding: { t: 0, r: 0, b: 0, l: 0, ...(padded === undefined ? {} : { [padded]: gap }) },
  }
}
