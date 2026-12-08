import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { resolvedTree } from "../../../catalog/index.js"
import { stageBands } from "./stage-bands.js"
import { stageLayout } from "../../../families/pipelines/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"
import { lineProblems } from "../../../line-problems.js"
import { kitFor } from "../../../parts/index.js"
import { problemRules } from "../../../problem-rules.js"
import { styles } from "../../../variables/index.js"
import { formats, variablesOf } from "../../../variables/index.js"

const card = (name: string, layer: string, type = "Service") => ({
  name,
  layer,
  type,
  technology: "Glue",
  does: "Checks rows",
})
const link = (from: string, to: string, says = "Reads rows", over = "SQL"): ZoneLink => ({ from, to, says, over })

const { theme } = styles[0]!
const { size } = formats[0]!
const kit = kitFor({ name: "stage-fixture" }, { theme, variables: variablesOf(theme, size) })
const refuse = (field: string, note: string): never => {
  throw new Error(`${field}: ${note}`)
}

function laidOut(child: Parameters<typeof resolvedTree>[1]) {
  const tree = resolvedTree("stage-fixture", child, { theme, size })
  const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const slide = slides[0]!
  const measure = doom.measureWith({})
  const layers = doom.resolveSlide(fold, slide, measure)
  expect(lineProblems(fold, layers)).toEqual([])
  expect(doom.slideLayoutProblems(fold, slide, layers, measure, problemRules)).toEqual([])
  const all = (layer: doom.Resolved, x = 0, y = 0): readonly (readonly [string, doom.Resolved, number, number])[] => [
    [doom.propOf(fold.nodes.get(doom.readNodeId(layer.id)!), "name") ?? "", layer, x, y],
    ...layer.children.flatMap((each) => all(each, x + layer.box.x, y + layer.box.y)),
  ]
  const found = new Map(all(layers[0]!).map(([name, layer, x, y]) => [name, { layer, x, y }]))
  return (name: string) => {
    const hit = found.get(name)
    if (hit === undefined) throw new Error(`No layer ${name}`)
    const { layer, x, y } = hit
    return { ...layer, box: { ...layer.box, x: layer.box.x + x, y: layer.box.y + y } }
  }
}

describe("stage columns", () => {
  const parts = [
    card("Orders", "Collect"),
    card("Check schema", "Clean"),
    card("Check keys", "Clean"),
    card("Check totals", "Clean"),
  ]

  it("keeps the row gap when a fanned-out link's ports line up", () => {
    const flows = [link("Orders", "Check schema"), link("Orders", "Check keys"), link("Orders", "Check totals")]
    const { cards } = stageLayout({ parts, links: flows, refuse }, kit)
    const [first, second] = [cards.get("Check schema")!, cards.get("Check keys")!]
    expect(second.y - first.y - first.h).toBe(kit.number("{sizing.stageLayout.rowGap}"))
  })

  it("shares one loop lane between returns that do not overlap", () => {
    const loops = [card("Orders", "Collect"), card("Check schema", "Clean"), card("Order facts", "Serve")]
    const flows = [
      link("Orders", "Check schema"),
      link("Check schema", "Order facts"),
      link("Check schema", "Orders", "Retries rows"),
      link("Order facts", "Check schema", "Rejects rows"),
    ]
    const { child, lanes } = stageLayout({ parts: loops, links: flows, refuse }, kit)
    const [left] = lanes.get("Check schema to Orders")!
    const [right] = lanes.get("Order facts to Check schema")!
    expect(left!.axis).toBe("y")
    expect(right!.at).toBe(left!.at)
    laidOut(child)
  })
})

describe("stage bands", () => {
  const lead = { name: "Lead", layer: "Lead", type: "Orchestrator", technology: "Agent Engine", does: "" }
  const store = { name: "Ledger", layer: "State", type: "Shared memory", technology: "Firestore", does: "" }
  const agents = [card("Demand analyst", "Demand", "Agent"), card("Stock planner", "Stock", "Agent")]
  const flows = [
    link("Lead", "Demand analyst", "Forecast sales"),
    link("Demand analyst", "Lead", "Sales forecast"),
    link("Lead", "Stock planner", "Check stock"),
    link("Stock planner", "Lead", "Stock gaps"),
    link("Demand analyst", "Ledger", "Writes forecast"),
    link("Stock planner", "Ledger", "Writes gaps"),
  ]
  const drawn = () =>
    stageBands({ parts: agents, above: lead, below: store, links: flows, refuse, cardFloor: 320 }, kit).child

  it("runs each handoff straight down or up between its band and its lane's card", () => {
    const named = laidOut(drawn())
    const above = named("Lead").box
    const below = named("Ledger").box
    for (const { from, to } of flows) {
      const { geometry, box } = named(`${from} to ${to}`)
      if (geometry?.kind !== "line") throw new Error("Expected a handoff line")
      const xs = new Set(geometry.points.map((point) => Math.round(point.x + box.x)))
      expect(xs.size, `${from} to ${to}`).toBe(1)
      const ys = geometry.points.map((point) => point.y + box.y)
      const top = Math.min(...ys)
      const bottom = Math.max(...ys)
      if (from === "Lead" || to === "Lead") expect(top).toBeCloseTo(above.y + above.h, 0)
      else expect(bottom).toBeCloseTo(below.y, 0)
    }
  })

  it("keeps the handoffs clear of the lane names and each plate off its neighbour's line", () => {
    const named = laidOut(drawn())
    for (const lane of ["Demand", "Stock"]) {
      const title = named(`${lane} name`).box
      const own = flows.filter(({ from, to }) => [from, to].some((end) => end.startsWith(lane)))
      for (const { from, to } of own.filter(({ from, to }) => from === "Lead" || to === "Lead")) {
        const { geometry, box } = named(`${from} to ${to}`)
        if (geometry?.kind !== "line") throw new Error("Expected a handoff line")
        expect(geometry.points[0]!.x + box.x).toBeGreaterThan(title.x + title.w)
      }
    }
  })

  it("names the handoff whose label cannot fit two lines in its slot", () => {
    const long = flows.map((each, at) =>
      at === 0 ? { ...each, says: "Forecast every regional sales channel for the coming quarter" } : each,
    )
    expect(() =>
      stageBands({ parts: agents, above: lead, below: store, links: long, refuse, cardFloor: 320 }, kit),
    ).toThrow(/shorten ".+" on Lead to Demand analyst to \d+ characters or fewer for this lane/)
  })
})
