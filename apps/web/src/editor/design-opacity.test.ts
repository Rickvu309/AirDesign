import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { panelOfMany, type PanelControl, type PanelModel } from "@/design/panel"
import { propOf } from "@airdesign/doom"
import { starts } from "@airdesign/doom/testing"
import { grow, landed, spot } from "./testing/doom-fixtures"
import { changeWrites, type ChangeContext } from "./design-panel/index"
import { nodeModel } from "./design-panel/index"

const solid = [{ kind: "solid" as const, color: { var: "accent1" as const } }]
const built = grow([
  { type: "shape", name: "faded", props: { box: spot(100, 100, 200, 100), fills: solid, opacity: 0.46 } },
  { type: "shape", name: "plain", props: { box: spot(400, 100, 200, 100), fills: solid } },
  { type: "frame", name: "empty", props: { box: spot(700, 100, 200, 100) }, children: [] },
  {
    type: "frame",
    name: "chart",
    props: { box: spot(100, 400, 400, 200), origin: { block: "column", props: {} } },
    children: [{ type: "shape", name: "bar", props: { box: spot(100, 400, 40, 200), fills: solid, opacity: 0.46 } }],
  },
])
const { ids, view, geometry } = built
const id = (name: string) => ids[name]!
const size = doom.deckOf(view).size
const slides = [] as readonly doom.NodeId[]

const modelOf = (name: string): PanelModel => nodeModel({ view, id: id(name), theme: doom.deckOf(view).theme, slides })

function opacity(model: PanelModel): PanelControl {
  const found = model.sections
    .flatMap((section) => section.strips.flat())
    .find((control) => control.field === "opacity")
  if (found === undefined) throw new Error("no opacity")
  return found
}

const write = (names: readonly string[], value: unknown) => {
  const context: ChangeContext = { view, ids: names.map(id), geometry, size, slides }
  return landed(view, changeWrites(context, opacity(modelOf(names[0]!)), value))
}

describe("a layer's opacity", () => {
  it("shows beside the fill in percent, as Figma's Appearance does, on a layer with or without a fill", () => {
    expect(opacity(modelOf("faded"))).toMatchObject({ kind: "percent", value: 46_000, mixed: false })
    expect(opacity(modelOf("plain")).value).toBe(100_000)
    expect(opacity(modelOf("empty")).value).toBe(100_000)
    expect(opacity(modelOf("faded")).desc).toEqual({ kind: "number", unit: "fraction", min: 0, max: 100_000 })
  })

  it("shows mixed for a selection whose opacities differ", () => {
    const many = panelOfMany([modelOf("faded"), modelOf("plain")])
    expect(opacity(many)).toMatchObject({ mixed: true, value: undefined })
  })

  it("sets it on a layer inside a block, keeping the block linked and marking the opacity as the person's own", () => {
    const context: ChangeContext = { view, ids: [id("bar")], geometry, size, slides }
    const landing = doom.land(view, changeWrites(context, opacity(modelOf("bar")), 40_000), {
      author: { kind: "person", id: "test" },
      once: "fade",
      measure: doom.measureWith({}),
      starts,
    })
    if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
    const { after } = landing
    expect(propOf(after.nodes.get(id("bar")), "opacity")).toBe(0.4)
    expect(propOf(after.nodes.get(id("bar")), "hand")).toEqual({ opacity: true })
    expect(propOf(after.nodes.get(id("chart")), "origin")).toEqual({ block: "column", props: {} })
  })

  it("writes what the person sets, on every selected layer", () => {
    const after = write(["faded", "plain"], 100_000)
    expect(propOf(after.nodes.get(id("faded")), "opacity")).toBe(1)
    expect(propOf(after.nodes.get(id("plain")), "opacity")).toBe(1)
    expect(propOf(write(["plain"], 25_500).nodes.get(id("plain")), "opacity")).toBe(0.255)
  })
})
