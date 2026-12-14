import type { Box } from "@airdesign/doom"
import type { Kit } from "../../parts/index.js"
import type { Gutter } from "./rows-lanes.js"

type Rect = Pick<Box, "x" | "y" | "w" | "h">

export function labelSlack(plates: readonly Rect[], gutters: readonly Gutter[], kit: Kit): number {
  const slack = kit.number("{sizing.rows.textSlack}")
  return Math.min(
    Infinity,
    ...plates.flatMap((plate) =>
      gutters
        .filter(({ axis, low, high }) => axis === "x" && plate.x >= low && plate.x + plate.w <= high)
        .map(({ low, high }) => high - low - plate.w * (1 + 2 * slack)),
    ),
  )
}
