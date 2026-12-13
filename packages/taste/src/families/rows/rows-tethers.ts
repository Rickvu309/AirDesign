import type { Box } from "@airdesign/doom"
import { type Child, drawBlock } from "../../tree/index.js"

type Rect = Pick<Box, "x" | "y" | "w" | "h">

export function tethered(
  tethers: readonly (readonly [string, string])[],
  cards: ReadonlyMap<string, Rect>,
  key: (name: string) => string,
): readonly Child[] {
  return tethers.flatMap(([owner, owned]) => {
    const one = cards.get(owner.trim())
    const two = cards.get(owned.trim())
    if (one === undefined || two === undefined) return []
    const [upper, lower] = one.y <= two.y ? [one, two] : [two, one]
    const low = Math.max(upper.x, lower.x)
    const high = Math.min(upper.x + upper.w, lower.x + lower.w)
    if (high <= low || lower.y <= upper.y + upper.h) return []
    const x = (low + high) / 2
    const from = { x, y: upper.y + upper.h }
    const to = { x, y: lower.y }
    return [
      drawBlock({
        type: "shape",
        name: `${key(owner)} owns ${key(owned)}`,
        props: {
          box: { x, y: from.y, w: 0, h: to.y - from.y, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          geometry: { kind: "line", start: from, end: to, route: "straight", arrows: ["none", "none"] },
          fills: [],
          strokes: [{ kind: "solid", color: { var: "text2" } }],
          stroke: { weight: "{stroke.thin}", align: "center", dash: "solid" },
        },
      }),
    ]
  })
}
