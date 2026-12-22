import { expect, it } from "vitest"
import { notedDraw } from "../../../testing/noted-draw.js"

const mapped = (lanes: number, size: string, kinds: readonly string[] = ["call", "event"], reached = lanes) => {
  const some = Array.from({ length: lanes }, (_, at) => String(at + 1))
  return {
    size,
    path: [],
    zones: some.map((at) => ({ name: `Lane ${at}`, team: `Team ${at}` })),
    elements: [
      { name: "Gate", layer: "", type: "Gateway", technology: "Kong", does: "Routes calls" },
      ...some.flatMap((at) => [
        { name: `Service ${at}`, layer: `Lane ${at}`, type: "Service", technology: "Go", does: "Does work" },
        { name: `Store ${at}`, layer: `Lane ${at}`, type: "Database", technology: "SQL", does: "Keeps rows" },
      ]),
    ],
    links: some.slice(0, reached).map((at) => ({
      from: "Gate",
      to: `Service ${at}`,
      kind: kinds[Number(at) % kinds.length]!,
      says: "Routes it",
      over: "HTTPS",
    })),
  }
}

it("notes a map of calls only and a gateway that reaches one lane, and draws both", () => {
  expect(notedDraw("microservices-map", {}).notes).toEqual([])
  const calls = notedDraw("microservices-map", mapped(2, "slide", ["call"], 1))
  expect(calls).toMatchObject({ refused: undefined, problems: [] })
  expect(calls.notes.map(({ field, code }) => `${field} ${code}`)).toEqual(["links block-form", "links block-form"])
})

it.each([
  ["slide", 3, /^box: .*px of width/],
  ["poster", 4, /px and the poster holds/],
])("notes more lanes than a %s reads well with and refuses %i by its width", (size, lanes, refused) => {
  const drawn = notedDraw("microservices-map", mapped(lanes, size))
  expect(drawn.notes[0]).toMatchObject({ field: "zones", note: expect.stringContaining(`${String(lanes)} lanes`) })
  expect(drawn.refused).toMatch(refused)
})
