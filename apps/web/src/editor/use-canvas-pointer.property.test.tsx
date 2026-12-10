import fc from "fast-check"
import { expect, it } from "vitest"
import { grow, paint, spot } from "./testing/doom-fixtures"
import { inJsdom, mounted as mount, pointed, pressed } from "./testing/pointer-harness"

inJsdom()

type Op =
  | { readonly kind: "down"; readonly at: number }
  | { readonly kind: "move"; readonly x: number; readonly y: number }
  | { readonly kind: "up" | "cancel" | "blur" | "lost" | "escape" }

const deck = grow([
  { type: "shape", props: { box: spot(100, 100, 300, 200), fills: paint } },
  { type: "shape", props: { box: spot(800, 500, 300, 200), fills: paint } },
])
const presses = [
  { x: 250, y: 200 },
  { x: 950, y: 600 },
  { x: 1500, y: 950 },
]

const ops: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ kind: fc.constant("down" as const), at: fc.nat(presses.length - 1) }),
  fc.record({
    kind: fc.constant("move" as const),
    x: fc.integer({ min: 0, max: 1920 }),
    y: fc.integer({ min: 0, max: 1080 }),
  }),
  fc.constantFrom(
    { kind: "up" as const },
    { kind: "cancel" as const },
    { kind: "blur" as const },
    { kind: "lost" as const },
    { kind: "escape" as const },
  ),
)

const mounted = (options: Partial<Parameters<typeof mount>[0]> = {}) => mount({ built: deck, ...options })

it("ends every gesture on release, cancel, a lost window, a lost capture or Escape, and a later move writes nothing", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(ops, { minLength: 1, maxLength: 12 }), async (sequence) => {
      const { pointer, stage, writes, flush, unmount } = await mounted()
      try {
        let at = { x: 0, y: 0 }
        for (const op of sequence) {
          if (op.kind === "down") {
            at = presses[op.at]!
            pointer.down(pointed(at.x, at.y, stage, 1))
          } else if (op.kind === "move") {
            at = { x: op.x, y: op.y }
            pointer.move(pointed(op.x, op.y, stage, pointer.dragging() ? 1 : 0))
            flush()
          } else {
            if (op.kind === "up") pointer.up(pointed(at.x, at.y, stage, 0))
            else if (op.kind === "cancel") pointer.cancel()
            else if (op.kind === "blur") window.dispatchEvent(new Event("blur"))
            else if (op.kind === "lost") stage.releasePointerCapture(pressed)
            else pointer.cancelDrag()
            expect(pointer.dragging()).toBe(false)
            const before = writes.count
            pointer.move(pointed(at.x + 200, at.y + 120, stage, 0))
            flush()
            expect(pointer.dragging()).toBe(false)
            expect(writes.count).toBe(before)
          }
        }
      } finally {
        await unmount()
      }
    }),
    { numRuns: 150 },
  )
})

const across = grow([
  {
    type: "shape",
    name: "line",
    props: {
      box: spot(0, 0, 1920, 1080),
      geometry: {
        kind: "line" as const,
        start: { x: 100, y: 500 },
        end: { x: 1800, y: 500 },
        route: "straight" as const,
        arrows: ["none", "none"] as const,
      },
      strokes: paint,
    },
  },
])

it("reaches a line within the same screen distance at the scale the Grid painted, whatever scale the editor last rendered", async () => {
  const scales = fc.constantFrom(0.05, 0.1, 0.25, 0.5, 1, 2)
  await fc.assert(
    fc.asyncProperty(
      scales,
      scales,
      fc.oneof(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 7, max: 80 })),
      fc.boolean(),
      async (painted, rendered, away, above) => {
        let hovered: string | null = "unset"
        const { pointer, stage, flush, unmount } = await mounted({
          built: across,
          scale: rendered,
          painted,
          onHover: (id) => {
            hovered = id
          },
        })
        try {
          const y = 500 * painted + (above ? -away : away)
          pointer.move(pointed(900 * painted, y, stage, 0))
          flush()
          expect(hovered !== null && hovered !== "unset", `${String(away)} px from the line`).toBe(away <= 3)
        } finally {
          await unmount()
        }
      },
    ),
    { numRuns: 60 },
  )
})
