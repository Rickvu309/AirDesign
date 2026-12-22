import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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

const ranked = (counts: readonly number[]) => {
  const items = counts.flatMap((count, rank) =>
    Array.from({ length: count }, (_, at) => ({
      name: `I${String(rank + 1)}${String(at + 1)}`,
      rank: String(rank + 1),
    })),
  )
  return {
    focus: "I11",
    items,
    links: items.slice(1).map(({ name, rank }) => ({ from: `I${String(Number(rank) - 1)}1`, to: name })),
  }
}

it("draws a crowded rank with a note, refuses thirteen items in px and a rank whose arrows cross", () => {
  expect(notedDraw("dependency-map", {}).notes).toEqual([])
  const wide = notedDraw("dependency-map", ranked([1, 7]))
  expect(wide).toMatchObject({ refused: undefined, problems: [] })
  expect(wide.notes).toEqual([{ field: "items", code: "block-count", note: expect.stringContaining("7 items") }])
  const tall = notedDraw("dependency-map", ranked([1, 4, 4, 4]))
  expect(tall.notes).toContainEqual(expect.objectContaining({ note: expect.stringContaining("13 items") }))
  expect(tall.refused).toMatch(/^box: .*px of height/)
  expect(notedDraw("dependency-map", ranked([1, 8])).refused).toMatch(/^items: .*arrows cross past 7/)
})
