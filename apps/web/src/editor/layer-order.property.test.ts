import fc from "fast-check"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { grow, landed } from "./testing/doom-fixtures"

const shown = (view: doom.Doom, slide: doom.NodeId): readonly doom.NodeId[] => view.children.get(slide) ?? []

it("moves picked layers exactly one visible place, or to the end, and keeps the others in order, ties included", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 2, max: 7 }),
      fc.array(fc.tuple(fc.nat(6), fc.nat(6)), { maxLength: 3 }),
      fc.uniqueArray(fc.nat(6), { minLength: 1, maxLength: 3 }),
      fc.constantFrom("forward" as const, "backward" as const, "front" as const, "back" as const),
      (count, ties, picks, direction) => {
        const built = grow(
          Array.from({ length: count }, (_, index) => ({ type: "shape" as const, name: `l${String(index)}` })),
        )
        const slide = built.slides[0]!
        let view = built.view
        for (const [from, to] of ties) {
          const ids = shown(view, slide)
          const place = doom.parentOf(view.nodes.get(ids[to % ids.length]!))!
          view = landed(view, [
            { node: ids[from % ids.length]!, prop: "parent", value: { id: place.id, at: place.at } },
          ])
        }
        const before = shown(view, slide)
        const chosen = new Set(picks.map((pick) => before[pick % before.length]!))
        const after = shown(landed(view, doom.reorderWrites(view, [...chosen], direction)), slide)
        const others = (order: readonly doom.NodeId[]) => order.filter((id) => !chosen.has(id))
        const picked = (order: readonly doom.NodeId[]) => order.filter((id) => chosen.has(id))
        expect(new Set(after)).toEqual(new Set(before))
        expect(others(after)).toEqual(others(before))
        expect(picked(after)).toEqual(picked(before))
        if (direction === "front") expect(after.slice(after.length - chosen.size)).toEqual(picked(before))
        else if (direction === "back") expect(after.slice(0, chosen.size)).toEqual(picked(before))
        else {
          const step = direction === "forward" ? 1 : -1
          for (const id of chosen) {
            const was = before.indexOf(id)
            const moved = after.indexOf(id) - was
            const ahead = before[was + step]
            expect([0, step]).toContain(moved)
            if (ahead !== undefined && !chosen.has(ahead)) expect(moved).toBe(step)
          }
        }
      },
    ),
    { numRuns: 300 },
  )
})
