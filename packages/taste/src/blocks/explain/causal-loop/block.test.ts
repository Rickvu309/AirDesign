import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const options = { theme, size }
const loops = [{ name: "Referrals", path: "Customers → Referrals" }]
const links = [
  { from: "Customers", to: "Referrals", sign: "+" },
  { from: "Referrals", to: "Customers", sign: "+" },
]

it("draws signed curves, an unboxed shared variable and separate loop marks", () => {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("causal-loop", {}, options)] }] })
  const nodes = [...grown.doom.nodes.values()]
  const named = (name: string) => nodes.find((node) => doom.propOf(node, "name") === name)
  expect(doom.propOf(named("Feedback topic"), "text")?.chars).toContain("service backlog")
  expect(nodes.filter((node) => doom.propOf(node, "text")?.chars === "Service backlog")).toHaveLength(1)
  expect(doom.propOf(named("Service backlog"), "fills") ?? []).toEqual([])
  expect(doom.propOf(named("R1"), "text")?.chars).toBe("R1")
  expect(doom.propOf(named("Loop name: R1"), "text")?.chars).toBe("Call spiral")
  expect(doom.propOf(named("Loop name: B1"), "text")?.chars).toContain("Target")
  expect(doom.propOf(named("Feedback key"), "text")?.chars).toContain("R reinforcing loop")
  expect(doom.propOf(named("Feedback key"), "text")?.chars).toContain("B balancing loop")
  const delayed = named("Staffing pressure → Staffed hours")
  expect(doom.propOf(delayed, "geometry")).toMatchObject({ kind: "line", route: "curve" })
  expect(doom.propOf(delayed, "text")?.chars).toContain("+ delay")
})

it("closes a two-variable loop and refuses an unknown sign or missing feedback link", () => {
  const props = { loops, links }
  expect(() => block("causal-loop", props, options)).not.toThrow()
  expect(() => block("causal-loop", { ...props, links: [{ ...links[0], sign: "?" }, links[1]] }, options)).toThrow(
    /links.*sign/,
  )
  expect(() => block("causal-loop", { ...props, links: links.slice(0, 1) }, options)).toThrow(/links.*close/)
})

const ringOf = (count: number, name = "V") => ({
  name: `Loop ${name}`,
  path: Array.from({ length: count }, (_, at) => `${name}${String(at)}`).join(" → "),
  links: Array.from({ length: count }, (_, at) => ({
    from: `${name}${String(at)}`,
    to: `${name}${String((at + 1) % count)}`,
    sign: "+",
  })),
})
const mapOf = (rings: readonly ReturnType<typeof ringOf>[]) => ({
  loops: rings.map(({ name, path }) => ({ name, path })),
  links: rings.flatMap(({ links }) => links),
})

it("draws a ring past nine variables and a fourth loop with a note, and refuses six loops in px", () => {
  expect(notedDraw("causal-loop", {}).notes).toEqual([])
  for (const [rings, note] of [
    [[ringOf(10)], "10 variables"],
    [[ringOf(14)], "14 variables"],
    [["A", "B", "C", "D"].map((name) => ringOf(3, name)), "4 loops"],
  ] as const) {
    const drawn = notedDraw("causal-loop", mapOf(rings))
    expect(drawn, note).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toContainEqual({
      field: "loops",
      code: "block-count",
      note: expect.stringContaining(note),
    })
  }
  const six = ["A", "B", "C", "D", "E", "F"].map((name) => ringOf(3, name))
  expect(notedDraw("causal-loop", mapOf(six)).refused).toMatch(/^box: .*px of width/)
})
