import type { Box } from "@airdesign/doom"
import type { Child } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"

export const darkMarks: ReadonlySet<string> = new Set([
  "k8s/helm",
  "tech/github",
  "tech/influxdb",
  "tech/kafka",
  "tech/mysql",
  "tech/terraform",
  "tech/websocket",
])

export function markPlate(
  name: string,
  icon: string,
  card: Pick<Box, "x" | "y" | "w">,
  node: { readonly icon: number; readonly inset: number; readonly gap: number },
  kit: Kit,
): readonly Child[] {
  if (!darkMarks.has(icon) || kit.number("{sizing.rows.lightMarks}") <= 0) return []
  const side = node.icon
  if (kit.number("{part.icon-badge.size.small}") !== side)
    throw new Error("rows: a mark plate takes exactly the card's icon slot")
  const box = {
    x: card.x + (card.w - side) / 2,
    y: card.y + node.inset,
    w: side,
    h: side,
    rotation: 0,
    flipH: false,
    flipV: false,
  }
  return [
    kit.part(
      "icon-badge",
      { name: `${name} plate`, icon, size: "small", shape: "square" },
      { box, sizing: { w: "fixed", h: "fixed" } },
    ),
  ]
}
