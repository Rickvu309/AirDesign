import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import type { PanelGradient } from "@/design/panel"
import { changeWrites, nodeModel } from "./design-panel/index"
import { hexes } from "./testing/design-adapter-art"
import { grow, landed, spot } from "./testing/doom-fixtures"

const glow = {
  kind: "gradient",
  shape: "radial",
  angle: 0,
  stops: [
    { at: 0, color: hexes.white, opacity: 0.9 },
    { at: 1, color: hexes.white, opacity: 0 },
  ],
  center: { x: 0.3, y: 0.2 },
  radius: { x: 0.5, y: 0.25 },
} satisfies doom.Paint

const { view, geometry, layer } = grow([
  { type: "shape", name: "card", props: { box: spot(0, 0, 200, 100), geometry: { kind: "rect" }, fills: [glow] } },
])
const card = layer("card")
const paint = nodeModel({ view, id: card, theme: testTheme, slides: [] })
  .sections.flatMap((section) => section.strips.flat())
  .find(({ trait, field }) => trait === "fills" && field === "paint")!
const { gradient } = paint.value as { readonly gradient: PanelGradient }

const fillsAfter = (edited: PanelGradient) => {
  const size = doom.deckOf(view).size
  const writes = changeWrites({ view, ids: [card], geometry, size, slides: [] }, paint, { gradient: edited })
  return doom.propOf(landed(view, writes).nodes.get(card), "fills")
}

it("keeps each stop's opacity and the gradient's place when a person edits a stop", () => {
  const [first, ...rest] = gradient.stops
  expect(fillsAfter({ ...gradient, stops: [{ ...first!, pos: 20_000 }, ...rest] })).toEqual([
    { ...glow, stops: [{ ...glow.stops[0], at: 0.2 }, glow.stops[1]] },
  ])
})

it("drops a radial gradient's place when a person makes it linear", () => {
  const linear = { ...gradient, shade: { linear: { angle: 0, scaled: false } } }
  expect(fillsAfter(linear)).toEqual([{ kind: "gradient", shape: "linear", angle: 0, stops: glow.stops }])
})
