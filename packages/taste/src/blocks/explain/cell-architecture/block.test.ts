import { expect, it } from "vitest"
import { notedDraw } from "../../../testing/noted-draw.js"

const celled = (router: number, roles: number, cells: number, size: string) => {
  const some = (count: number) => Array.from({ length: count }, (_, at) => String(at + 1))
  return {
    size,
    path: [],
    router: some(router).map((at) => ({
      name: `Router ${at}`,
      type: "Router",
      technology: "",
      does: "Routes by name",
    })),
    roles: some(roles).map((at) => ({
      name: `Role ${at}`,
      type: `Tier ${at}`,
      technology: "Go",
      does: "Does work",
      over: "TCP",
    })),
    cells: some(cells).map((at) => ({ name: `Cell ${at}`, keys: `Range ${at}` })),
  }
}

it("notes more routing parts, roles and cells than read well, and refuses only what cannot fit", () => {
  expect(notedDraw("cell-architecture", {}).notes).toEqual([])
  const routed = notedDraw("cell-architecture", celled(3, 2, 2, "slide"))
  expect(routed).toMatchObject({ refused: undefined, problems: [] })
  expect(routed.notes).toEqual([
    { field: "router", code: "block-count", note: expect.stringContaining("3 routing parts are more than the 2") },
  ])
  const base = celled(1, 2, 2, "slide")
  const cells = base.cells.map((cell, at) => ({ ...cell, name: `AZ ${String(at + 1)}` }))
  const zones = notedDraw("cell-architecture", { ...base, cells, failed: "AZ 2" })
  expect(zones).toMatchObject({ refused: undefined, problems: [] })
  expect(zones.notes).toEqual([
    { field: "cells", code: "block-form", note: expect.stringContaining("high-availability") },
  ])
  const slide = notedDraw("cell-architecture", celled(1, 2, 3, "slide"))
  expect(slide.notes[0]).toMatchObject({ field: "cells", note: expect.stringContaining("Use size auto or poster") })
  expect(slide.refused).toMatch(/^box: .*px of height/)
  const poster = notedDraw("cell-architecture", celled(1, 2, 6, "poster"))
  expect(poster.notes[0]).toMatchObject({
    field: "cells",
    note: expect.stringContaining("6 cells are more than the 3"),
  })
  expect(poster.refused).toMatch(/px of height/)
})

it("refuses one cell, a cell with no keys and an unknown failed cell", () => {
  for (const [props, said] of [
    [{ failed: "Cell 9" }, "name the failed cell"],
    [
      {
        cells: [
          { name: "Cell 1", keys: "" },
          { name: "Cell 2", keys: "N to Z" },
        ],
      },
      "the keys the router sends",
    ],
    [{ failure: "" }, "say what failed"],
  ] as const)
    expect(notedDraw("cell-architecture", props).refused).toContain(said)
})
