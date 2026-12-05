import fc from "fast-check"
import { nodeId } from "@airdesign/doom"
import { expect, it } from "vitest"
import { gridShown, keptGridShows } from "./grid-camera"
import { gridLayout } from "./grid-layout"

const groups = fc.array(fc.integer({ min: 0, max: 12 }), { minLength: 1, maxLength: 5 }).map((sizes) => {
  let made = 0
  return sizes.map((size) => Array.from({ length: size }, () => nodeId(`s:${String(++made)}`)))
})
const camera = fc.oneof(
  fc.constant("fit" as const),
  fc.record({
    x: fc.integer({ min: -200_000, max: 200_000 }),
    y: fc.integer({ min: -200_000, max: 200_000 }),
    scale: fc.constantFrom(0.02, 0.1, 0.3, 1, 2.5, 8),
  }),
)
const room = fc.record({ width: fc.integer({ min: 0, max: 3000 }), height: fc.integer({ min: 0, max: 2000 }) })
const slide = fc.constantFrom(
  { width: 1920, height: 1080 },
  { width: 1080, height: 1920 },
  { width: 1000, height: 1000 },
)

it("always leaves at least one slide in view after a resize, a pan or a zoom, and keeps a camera that shows one", () => {
  fc.assert(
    fc.property(
      groups,
      slide,
      camera,
      room,
      fc.option(fc.nat(40), { nil: undefined }),
      (grouped, size, held, shown, focus) => {
        const layout = gridLayout(grouped, size)
        const kept = keptGridShows(held, layout, shown, focus)
        const empty = layout.cards.length === 0 || shown.width === 0 || shown.height === 0
        if (kept !== "fit" && !empty) expect(gridShown(layout, kept, shown, 0).length).toBeGreaterThan(0)
        if (held !== "fit" && (shown.width === 0 || shown.height === 0 || gridShown(layout, held, shown, 0).length > 0))
          expect(kept).toBe(held)
        if (kept !== "fit") expect(kept.scale).toBe(held === "fit" ? kept.scale : held.scale)
      },
    ),
    { numRuns: 500 },
  )
})
