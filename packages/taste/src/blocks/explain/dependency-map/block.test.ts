import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"

const { theme } = styles[0]!
const { size } = formats[0]!

it("draws the direct and indirect path and gives mutual dependencies two arrowheads", () => {
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("dependency-map", {}, { theme, size })] }],
  })
  const nodes = [...grown.doom.nodes.values()]
  const named = (name: string) => nodes.find((node) => doom.propOf(node, "name") === name)
  for (const name of [
    "Booking portal → Booking service",
    "Booking service → Availability index",
    "Booking portal → Availability index",
  ])
    expect(doom.propOf(named(name), "geometry")).toMatchObject({ kind: "line", arrows: ["none", "triangle"] })
  expect(doom.propOf(named("Identity service → Key store"), "geometry")).toMatchObject({
    kind: "line",
    arrows: ["triangle", "triangle"],
  })
  expect(doom.propOf(named("Arrow key"), "text")?.chars).toBe("Arrow points to what an item depends on")
})

it("names an unresolved prerequisite and refuses unknown endpoints", () => {
  const items = [
    { name: "Portal", rank: "1" },
    { name: "To be assessed", rank: "2", status: "unresolved" },
  ]
  const props = { focus: "Portal", items }
  expect(() =>
    block("dependency-map", { ...props, links: [{ from: "Portal", to: "To be assessed" }] }, { theme, size }),
  ).not.toThrow()
  expect(() => block("dependency-map", { ...props, links: [{ from: "Portal", to: "" }] }, { theme, size })).toThrow(
    /links.*prerequisite/,
  )
})
