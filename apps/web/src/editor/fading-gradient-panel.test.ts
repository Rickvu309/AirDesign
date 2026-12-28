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

it("fades a stop and moves and stretches the gradient when a person types new values", () => {
  const [first, ...rest] = gradient.stops
  const path = { centerX: 75_000, centerY: 20_000, width: 80_000, height: 50_000 }
  expect(fillsAfter({ ...gradient, stops: [{ ...first!, opacity: 40_000 }, ...rest], shade: { path } })).toEqual([
    {
      ...glow,
      stops: [{ ...glow.stops[0], opacity: 0.4 }, glow.stops[1]],
      center: { x: 0.75, y: 0.2 },
      radius: { x: 0.4, y: 0.25 },
    },
  ])
})

it("stores no opacity and no place for a solid stop in a centered gradient", () => {
  const solid = gradient.stops.map((stop) => ({ ...stop, opacity: 100_000 }))
  const path = { centerX: 50_000, centerY: 50_000, width: 100_000, height: 100_000 }
  expect(fillsAfter({ ...gradient, stops: solid, shade: { path } })).toEqual([
    { kind: "gradient", shape: "radial", angle: 0, stops: glow.stops.map(({ at, color }) => ({ at, color })) },
  ])
})

it("keeps each selected layer's own place when a person changes only a color", () => {
  const far = { ...glow, center: { x: 1 / 3, y: 0.8 }, radius: { x: 0.1, y: 0.1 } }
  const rect = { kind: "rect" } as const
  const pair = grow([
    { type: "shape", name: "one", props: { box: spot(0, 0, 200, 100), geometry: rect, fills: [glow] } },
    { type: "shape", name: "two", props: { box: spot(300, 0, 200, 100), geometry: rect, fills: [far] } },
  ])
  const ids = [pair.layer("one"), pair.layer("two")]
  const context = { view: pair.view, ids, geometry: pair.geometry, size: doom.deckOf(pair.view).size, slides: [] }
  const placesAfter = (edited: PanelGradient) => {
    const { nodes } = landed(pair.view, changeWrites(context, paint, { gradient: edited }))
    return ids.map((id) => doom.propOf(nodes.get(id), "fills")![0])
  }
  const stops = gradient.stops.map((stop) => ({ ...stop, color: hexes.green }))
  expect(placesAfter({ ...gradient, stops })).toMatchObject([
    { center: glow.center, radius: glow.radius },
    { center: far.center, radius: far.radius },
  ])
  if (!("path" in gradient.shade)) throw new Error("The gradient is not radial")
  const moved = { path: { ...gradient.shade.path, centerX: 90_000 } }
  expect(placesAfter({ ...gradient, shade: moved })).toMatchObject([
    { center: { x: 0.9, y: 0.2 }, radius: glow.radius },
    { center: { x: 0.9, y: 0.8 }, radius: far.radius },
  ])
})

it("drops a radial gradient's place when a person makes it linear", () => {
  const linear = { ...gradient, shade: { linear: { angle: 0, scaled: false } } }
  expect(fillsAfter(linear)).toEqual([{ kind: "gradient", shape: "linear", angle: 0, stops: glow.stops }])
})
