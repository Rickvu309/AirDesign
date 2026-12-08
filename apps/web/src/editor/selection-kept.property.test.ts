import fc from "fast-check"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { geometryOf } from "@/editing/slide-geometry"
import { kept } from "./deck-session/selection"
import { grow, landed, paint, spot } from "./testing/doom-fixtures"

const built = grow([
  { type: "shape", name: "a", props: { box: spot(0, 0, 100, 100), fills: paint } },
  { type: "shape", name: "b", props: { box: spot(200, 0, 100, 100), fills: paint } },
  {
    type: "frame",
    name: "group",
    props: { box: spot(0, 300, 800, 300), fills: paint },
    children: [
      { type: "shape", name: "c", props: { box: spot(0, 0, 100, 100), fills: paint } },
      { type: "shape", name: "d", props: { box: spot(200, 0, 100, 100), fills: paint } },
    ],
  },
])
const names = ["a", "b", "group", "c", "d"] as const
const id = (name: (typeof names)[number]) => built.ids[name]!

it("keeps only selected layers the slide still shows, in their order, and steps out of a gone container", () => {
  fc.assert(
    fc.property(
      fc.uniqueArray(fc.constantFrom(...names), { maxLength: 5 }),
      fc.constantFrom(null, "group" as const),
      fc.uniqueArray(fc.constantFrom(...names), { maxLength: 5 }),
      (picked, inside, deleted) => {
        const view = landed(
          built.view,
          deleted.map((name) => ({ node: id(name), prop: "parent", value: null })),
        )
        const geometry = geometryOf(doom.resolveSlide(view, built.slides[0]!, built.measure))
        const selection = { ids: picked.map(id), inside: inside === null ? null : id(inside) }
        const after = kept(selection, geometry)
        expect(after.ids).toEqual(selection.ids.filter((each) => geometry.byId.has(each)))
        if (after.inside !== null) expect(geometry.byId.has(after.inside)).toBe(true)
        if (after.ids.length === 0 && selection.ids.length > 0) expect(after.inside).toBeNull()
        if (
          after.ids.length === selection.ids.length &&
          (selection.inside === null || geometry.byId.has(selection.inside))
        )
          expect(after).toBe(selection)
        expect(kept(after, geometry)).toBe(after)
      },
    ),
    { numRuns: 300 },
  )
})
