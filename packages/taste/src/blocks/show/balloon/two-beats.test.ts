import { expect, it } from "vitest"

import { block, formats, style } from "../../../index.js"
import variables from "../../../../files/variables/by-need/show.json" with { type: "json" }
import { type Look, letterBalloon, lookNames } from "../../../families/lettering/index.js"

const look = Object.fromEntries(
  lookNames.map((name) => [name, (variables.base as Record<string, unknown>)[`sizing.balloon.${name}`] as number]),
) as Look

it.each([
  [440, 300],
  [600, 400],
  [300, 500],
])("letters two beats for a speaker below them in a %i x %i box, the tail leaving the lower balloon", (w, h) => {
  const words = { text: "Anh đến muộn rồi.", then: "Lại nữa" }
  const { theme } = style("neutral")!
  expect(() =>
    block("balloon", { ...words, tail: [w / 2, h + 200] }, { theme, size: formats[0]!.size, room: { w, h } }),
  ).not.toThrow()
  const got = letterBalloon({ ...words, style: "speech", size: 26, least: 18, tail: [w / 2, h + 200] }, { w, h }, look)
  if ("refused" in got) throw new Error("refused")
  expect(got.strokes.filter(({ tip }) => tip !== undefined).map(({ name }) => name)).toEqual(["Balloon 2"])
})
