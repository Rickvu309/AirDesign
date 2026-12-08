import fc from "fast-check"
import { expect, it } from "vitest"
import { bakeLayout } from "../layout/bake-layout.js"
import { type TreeNode, TreeRefused, doomFromTree } from "../history/doom-tree.js"
import { propOf } from "../model/doom-walk.js"
import { solveLayout } from "../layout/solve-layout.js"
import { column, measure, padding, plainTheme, row, spot, words } from "../testing/doom-fixtures-art.js"
import { land } from "../testing/sample-deck.js"

const phrase = fc
  .array(fc.constantFrom("Revenue", "grew", "in", "every", "region", "across", "Q3", "margins", "held"), {
    minLength: 1,
    maxLength: 14,
  })
  .map((list) => list.join(" "))

type Child =
  | { readonly kind: "block"; readonly w: number; readonly h: number; readonly fill: boolean; readonly hidden: boolean }
  | { readonly kind: "text"; readonly chars: string; readonly w: number; readonly resize: "height" | "widthAndHeight" }

const child: fc.Arbitrary<Child> = fc.oneof(
  fc.record({
    kind: fc.constant("block" as const),
    w: fc.integer({ min: 10, max: 300 }),
    h: fc.integer({ min: 10, max: 200 }),
    fill: fc.boolean(),
    hidden: fc.boolean(),
  }),
  fc.record({
    kind: fc.constant("text" as const),
    chars: phrase,
    w: fc.integer({ min: 60, max: 600 }),
    resize: fc.constantFrom("height" as const, "widthAndHeight" as const),
  }),
)

const frame: fc.Arbitrary<Frame> = fc.record({
  mode: fc.constantFrom("row" as const, "column" as const),
  gap: fc.integer({ min: 0, max: 40 }),
  pad: fc.integer({ min: 0, max: 40 }),
  hug: fc.boolean(),
  children: fc.array(child, { minLength: 1, maxLength: 5 }),
})

function treeOf(shape: Frame, drop?: number): TreeNode {
  const layout = (shape.mode === "row" ? row : column)({}, shape.gap, padding(shape.pad))
  const children = shape.children.flatMap((each, at): TreeNode[] => {
    if (at === drop) return []
    const name = `c${String(at)}`
    if (each.kind === "text")
      return [
        {
          type: "shape",
          name,
          props: { box: spot(0, 0, each.w, 20), text: words(each.chars, { resize: each.resize }) },
        },
      ]
    return [
      {
        type: "frame",
        name,
        props: {
          box: spot(0, 0, each.w, each.h),
          ...(each.fill
            ? { sizing: shape.mode === "row" ? { w: "fill", h: "fixed" } : { w: "fixed", h: "fill" } }
            : {}),
          ...(each.hidden ? { hidden: true } : {}),
        },
      },
    ]
  })
  return {
    type: "frame",
    name: "frame",
    props: { box: spot(100, 80, 640, 480), layout, ...(shape.hug ? { sizing: { w: "hug", h: "hug" } } : {}) },
    children,
  }
}

type Frame = { mode: "row" | "column"; gap: number; pad: number; hug: boolean; children: readonly Child[] }

function grown(shape: Frame, drop?: number) {
  const made = doomFromTree({ theme: plainTheme, slides: [{ children: [treeOf(shape, drop)] }] })
  return { ...made, boxes: (doom = made.doom) => solveLayout(doom, made.slides[0]!, measure) }
}

it("gives every growing text a box that holds its measured words", () => {
  fc.assert(
    fc.property(frame, (shape) => {
      const deck = grown(shape)
      const boxes = deck.boxes()
      shape.children.forEach((each, at) => {
        if (each.kind !== "text") return
        const id = deck.ids[`c${String(at)}`]!
        const box = boxes.get(id)!
        const text = propOf(deck.doom.nodes.get(id), "text")!
        const measured = measure(text, plainTheme, each.resize === "height" ? box.w : null)
        expect(box.h).toBeGreaterThanOrEqual(measured.h - 1e-6)
        if (each.resize === "widthAndHeight") expect(box.w).toBeGreaterThanOrEqual(measured.w - 1e-6)
      })
    }),
    { numRuns: 150 },
  )
})

it("bakes auto layout away without moving or resizing any showing layer", () => {
  fc.assert(
    fc.property(frame, (shape) => {
      const deck = grown(shape)
      const before = deck.boxes()
      const baked = land(deck.doom, bakeLayout(deck.doom, deck.ids.frame!, measure))
      const after = deck.boxes(baked)
      for (const [name, id] of Object.entries(deck.ids)) {
        if (propOf(deck.doom.nodes.get(id), "hidden") === true) continue
        if (name === "frame" || name.startsWith("c")) expect(after.get(id), name).toEqual(before.get(id))
      }
    }),
    { numRuns: 150 },
  )
})

it("lays out a frame's showing layers as if its hidden layers were not there", () => {
  fc.assert(
    fc.property(frame, (shape) => {
      const hidden = shape.children.findIndex((each) => each.kind === "block" && each.hidden)
      if (hidden < 0) return
      const withHidden = grown(shape)
      const without = grown(shape, hidden)
      const shown = withHidden.boxes()
      const alone = without.boxes()
      shape.children.forEach((each, at) => {
        if (at === hidden || (each.kind === "block" && each.hidden)) return
        const name = `c${String(at)}`
        expect(shown.get(withHidden.ids[name]!), name).toEqual(alone.get(without.ids[name]!))
      })
    }),
    { numRuns: 150 },
  )
})

const extreme = fc
  .tuple(fc.constantFrom(-1, 1), fc.double({ min: 1, max: 9.99, noNaN: true }), fc.integer({ min: -300, max: 300 }))
  .map(([sign, mantissa, exponent]) => sign * mantissa * 10 ** exponent)
const datum = fc.oneof(fc.constant(0), fc.double({ min: -1e15, max: 1e15, noNaN: true }))

it("gives every plotted layer a box of finite numbers, or refuses the scale by field", () => {
  fc.assert(
    fc.property(
      fc.oneof(
        fc.tuple(extreme, extreme),
        fc.integer({ min: -320, max: -250 }).map((exponent) => [0, 10 ** exponent] as [number, number]),
      ),
      fc.integer({ min: 1, max: 6 }),
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.array(fc.tuple(datum, datum, fc.nat(5)), { minLength: 1, maxLength: 5 }),
      ([one, two], count, share, marks) => {
        const [min, max] = one <= two ? [one, two] : [two, one]
        const children: TreeNode[] = marks.map(([from, to, band], at) => ({
          type: "frame",
          name: `m${String(at)}`,
          props: { box: spot(0, 0, 1, 1), plot: { x: [from, to], y: band % count }, sizing: { w: "fill", h: "fixed" } },
        }))
        const tree: TreeNode = {
          type: "frame",
          name: "chart",
          props: {
            box: spot(0, 0, 1000, 500),
            layout: {
              mode: "plot",
              x: { kind: "linear", min, max },
              y: { kind: "band", count, share },
              padding: padding(0),
            },
          },
          children,
        }
        let made: ReturnType<typeof doomFromTree>
        try {
          made = doomFromTree({ theme: plainTheme, slides: [{ children: [tree] }] })
        } catch (thrown) {
          if (thrown instanceof TreeRefused) return
          throw thrown
        }
        for (const [id, box] of solveLayout(made.doom, made.slides[0]!, measure))
          expect([box.x, box.y, box.w, box.h].every(Number.isFinite), id).toBe(true)
      },
    ),
    { numRuns: 200 },
  )
})
