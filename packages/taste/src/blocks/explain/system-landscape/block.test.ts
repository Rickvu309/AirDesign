import { expect, it } from "vitest"
import { notedDraw } from "../../../testing/noted-draw.js"

const estate = (domains: number, each: number, people: number, size: string) => {
  const some = (count: number) => Array.from({ length: count }, (_, at) => String(at + 1))
  const words = { does: "Does work", owner: "Team" }
  return {
    size,
    path: [],
    zones: some(domains).map((at) => ({ name: `Domain ${at}`, icon: "" })),
    elements: [
      ...some(domains).flatMap((at) =>
        some(each).map((row) => ({
          name: `App ${at}${row}`,
          layer: `Domain ${at}`,
          type: "Software System",
          ...words,
        })),
      ),
      ...some(people).map((at) => ({ name: `Person ${at}`, layer: "", type: "Person", ...words })),
    ],
    links: [
      ...some(domains - 1).map((at) => ({
        from: `App ${at}1`,
        to: `App ${String(Number(at) + 1)}1`,
        says: "Sends orders",
        over: "HTTPS",
      })),
      ...some(people).map((at) => ({
        from: `Person ${at}`,
        to: `App ${String(((Number(at) - 1) % domains) + 1)}1`,
        says: "Opens it",
        over: "HTTPS",
      })),
    ],
  }
}

it("notes more outsiders than read well, an estate with no crossing flow and a focal system", () => {
  expect(notedDraw("system-landscape", {}).notes).toEqual([])
  const base = estate(2, 2, 1, "slide")
  const flow = (from: string, to: string) => ({ from, to, says: "Sends orders", over: "HTTPS" })
  for (const [props, field, said] of [
    [estate(2, 1, 3, "slide"), "elements", "3 people and outside systems are more than the 2"],
    [{ ...base, links: [flow("App 11", "App 12"), flow("Person 1", "App 11")] }, "links", "no flow crosses"],
    [
      { ...base, links: [flow("App 11", "App 21"), flow("App 11", "App 12"), flow("Person 1", "App 11")] },
      "links",
      "focal system",
    ],
  ] as const) {
    const drawn = notedDraw("system-landscape", props)
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes[0]).toMatchObject({ field, note: expect.stringContaining(said) })
  }
})

it.each([
  ["slide", 4, /^box: .*px of width/],
  ["poster", 5, /px and the poster holds/],
])("notes more domains than a %s reads well with and refuses %i by its width", (size, domains, refused) => {
  const drawn = notedDraw("system-landscape", estate(domains, 1, 0, size))
  expect(drawn.notes[0]).toMatchObject({ field: "zones", note: expect.stringContaining(`${String(domains)} domains`) })
  expect(drawn.refused).toMatch(refused)
})
