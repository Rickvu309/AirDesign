import { expect, it } from "vitest"
import { notedDraw } from "../../../testing/noted-draw.js"

const hopped = (count: number, over = "SQL") => {
  const names = Array.from({ length: count }, (_, at) => `Svc ${String(at + 1)}`)
  return {
    elements: names.map((name) => ({
      name,
      layer: `${name} tier`,
      type: "Service",
      technology: "Go",
      does: "Does work",
    })),
    links: names.slice(1).map((to, at) => ({ from: names[at]!, to, over })),
    hops: names.map((name) => ({ name, ms: 20 })),
    budget: { name: "Budget", ms: 300 },
  }
}

it("notes more hops than read well and a hop with no protocol, and draws them", () => {
  expect(notedDraw("request-path", {}).notes).toEqual([])
  for (const [props, field, code] of [
    [hopped(6), "elements", "block-count"],
    [hopped(2, ""), "links", "block-form"],
  ] as const) {
    const drawn = notedDraw("request-path", props)
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toEqual([{ field, code, note: expect.any(String) }])
  }
  expect(notedDraw("request-path", hopped(8)).refused).toMatch(/so its label fits the lane/)
})

it("refuses hops that pass the budget or have no allocation", () => {
  expect(notedDraw("request-path", { ...hopped(3), budget: { name: "Budget", ms: 30 } }).refused).toContain("exceed")
  expect(notedDraw("request-path", { ...hopped(3), hops: [{ name: "Svc 1", ms: 20 }] }).refused).toContain("latency")
})
