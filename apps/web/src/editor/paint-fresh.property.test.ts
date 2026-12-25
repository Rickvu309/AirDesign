import fc from "fast-check"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { landed, paint, spot } from "./testing/doom-fixtures"

type Step =
  | { readonly kind: "box"; readonly at: number; readonly x: number; readonly w: number; readonly rotation: number }
  | { readonly kind: "fill"; readonly at: number; readonly color: string }
  | { readonly kind: "text"; readonly at: number; readonly chars: string }
  | { readonly kind: "hide"; readonly at: number; readonly hidden: boolean }
  | { readonly kind: "radius"; readonly at: number; readonly radius: number }
  | { readonly kind: "fonts" }
  | { readonly kind: "undo" }

const step: fc.Arbitrary<Step> = fc.oneof(
  fc.record({
    kind: fc.constant("box" as const),
    at: fc.nat(5),
    x: fc.integer({ min: 0, max: 1200 }),
    w: fc.integer({ min: 10, max: 600 }),
    rotation: fc.constantFrom(0, 45, 90),
  }),
  fc.record({
    kind: fc.constant("fill" as const),
    at: fc.nat(5),
    color: fc.constantFrom("accent1", "accent2", "text"),
  }),
  fc.record({
    kind: fc.constant("text" as const),
    at: fc.nat(5),
    chars: fc.constantFrom("", "A", "Two words", "Line\nbreak\n"),
  }),
  fc.record({ kind: fc.constant("hide" as const), at: fc.nat(5), hidden: fc.boolean() }),
  fc.record({ kind: fc.constant("radius" as const), at: fc.nat(5), radius: fc.constantFrom(0, 6, 30) }),
  fc.constant({ kind: "fonts" as const }),
  fc.constant({ kind: "undo" as const }),
)

function opened() {
  const words = (chars: string) => doom.textFromMarkdown(chars, "body")
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: [
          { type: "shape", name: "a", props: { box: spot(40, 40, 300, 120), fills: paint, text: words("Title") } },
          { type: "shape", name: "b", props: { box: spot(400, 40, 200, 200), fills: paint } },
          {
            type: "frame",
            name: "group",
            props: { box: spot(100, 400, 800, 300), fills: paint },
            children: [
              { type: "shape", name: "c", props: { box: spot(10, 10, 200, 80), fills: paint, text: words("Inside") } },
              { type: "shape", name: "d", props: { box: spot(300, 10, 200, 80), fills: paint } },
            ],
          },
        ],
      },
    ],
  })
  return {
    view: grown.doom,
    slide: grown.slides[0]!,
    ids: ["a", "b", "group", "c", "d"].map((name) => grown.ids[name]!),
  }
}

function writesOf(
  view: doom.Doom,
  ids: readonly doom.NodeId[],
  each: Exclude<Step, { kind: "fonts" | "undo" }>,
): readonly doom.Write[] {
  const node = ids[each.at % ids.length]!
  const was = view.nodes.get(node)!
  if (each.kind === "box") {
    const box = doom.propOf(was, "box")!
    return [{ node, prop: "box", value: { ...box, x: each.x, w: each.w, rotation: each.rotation } }]
  }
  if (each.kind === "fill") return [{ node, prop: "fills", value: [{ kind: "solid", color: { var: each.color } }] }]
  if (each.kind === "hide") return [{ node, prop: "hidden", value: each.hidden }]
  if (each.kind === "radius") return [{ node, prop: "radius", value: each.radius }]
  if (doom.propOf(was, "text") === undefined || was.type !== "shape") return []
  return [{ node, prop: "text", value: { ...doom.propOf(was, "text")!, ...doom.textFromMarkdown(each.chars, "body") } }]
}

const fresh = (view: doom.Doom): doom.Doom =>
  structuredClone({
    ...view,
    nodes: new Map(view.nodes),
    revs: new Map(view.revs),
    children: new Map(view.children),
    onces: new Map(view.onces),
  })

const wide = {
  ascent: 1,
  descent: 0.25,
  advances: Object.fromEntries([..."AabcdefgiklnorsTtuwI "].map((char) => [char, 0.9])),
}
const arrived = (count: number) => (count % 2 === 0 ? doom.measureWith({}) : doom.measureWith({ Inter: wide }))

it("paints the newest deck in every view after any edits, font arrivals and undos, the same as a fresh paint", () => {
  fc.assert(
    fc.property(fc.array(step, { minLength: 1, maxLength: 10 }), (steps) => {
      const start = opened()
      let view = start.view
      const views = (measure: doom.Measure): doom.Measure[] =>
        Array.from({ length: 3 }, () => (text, theme, width, fit) => measure(text, theme, width, fit))
      let measures = views(doom.measureWith({}))
      let arrivals = 0
      const made: doom.Doom[] = []
      for (const measure of measures) doom.resolveSlide(view, start.slide, measure)
      for (const each of steps) {
        if (each.kind === "fonts") measures = views(arrived(++arrivals))
        else if (each.kind === "undo") view = made.pop() ?? view
        else {
          const writes = writesOf(view, start.ids, each)
          if (writes.length === 0) continue
          made.push(view)
          view = landed(view, writes)
        }
        const painted = measures.map((measure) => doom.resolveSlide(view, start.slide, measure))
        const again = doom.resolveSlide(fresh(view), start.slide, measures[0]!)
        for (const each of painted) expect(each).toEqual(again)
      }
    }),
    { numRuns: 120 },
  )
})
