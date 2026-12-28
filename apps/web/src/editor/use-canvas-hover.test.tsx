import { describe, expect, it } from "vitest"
import { grow, paint, spot } from "./testing/doom-fixtures"
import { inJsdom, mounted, pointed } from "./testing/pointer-harness"

inJsdom()

const deck = grow([
  { type: "shape", name: "first", props: { box: spot(100, 100, 200, 200), fills: paint } as never },
  { type: "shape", name: "second", props: { box: spot(600, 100, 200, 200), fills: paint } as never },
])

describe("useCanvasHover rAF coalescing", () => {
  it("coalesces rapid pointermove bursts to a single hover update per animation frame", async () => {
    const hovered: (string | null)[] = []
    const { pointer, stage, flush, unmount } = await mounted({
      built: deck,
      onHover: (id) => {
        hovered.push(id)
      },
    })
    try {
      for (let step = 0; step < 10; step += 1) {
        pointer.move(pointed(150 + step, 150, stage, 0))
      }
      pointer.move(pointed(650, 150, stage, 0))
      expect(hovered).toEqual([])
      flush()
      expect(hovered).toEqual([deck.layer("second")])
    } finally {
      await unmount()
    }
  })

  it("cancels pending hover work on pointerleave and pointerdown", async () => {
    const hovered: (string | null)[] = []
    const { pointer, stage, flush, unmount } = await mounted({
      built: deck,
      onHover: (id) => {
        hovered.push(id)
      },
    })
    try {
      pointer.move(pointed(150, 150, stage, 0))
      stage.dispatchEvent(new Event("pointerleave"))
      flush()
      expect(hovered).toEqual([null])

      hovered.length = 0
      pointer.move(pointed(150, 150, stage, 0))
      pointer.down(pointed(150, 150, stage, 1))
      flush()
      expect(hovered).toEqual([])
      pointer.up(pointed(150, 150, stage, 0))
      expect(hovered).toEqual([deck.layer("first")])
    } finally {
      await unmount()
    }
  })
})
