import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, styles, variablesOf } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Drawn = { readonly name: string; readonly box: Box; readonly node: doom.Node }

function drawn(props: object, room?: { readonly w: number }) {
  const made = block("workstreams", props, { theme, size, ...(room === undefined ? {} : { room }) })
  const tree =
    room === undefined
      ? made
      : ({
          ...made,
          props: { ...(made.props as object), box: { ...(made.props as { box: Box }).box, w: room.w } },
        } as doom.TreeNode)
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const layers: Drawn[] = []
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      layers.push({ name: doom.propOf(stored, "name") ?? "", box, node: stored })
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  const one = (name: string) => {
    const found = layers.filter((layer) => layer.name === name)
    expect(
      found.map(({ name: each }) => each),
      name,
    ).toEqual([name])
    return found[0]!
  }
  const root = one("Workstreams").node.id
  return {
    form: (made.props as { origin: { form?: string } }).origin.form ?? "regular",
    minimum: (made.props as { sizing: { minW: number } }).sizing.minW,
    at: (name: string) => one(name).box,
    has: (name: string) => layers.some((layer) => layer.name === name),
    text: (name: string) => doom.propOf(one(name).node, "text")!.chars,
    lines: (name: string) => doom.propOf(one(name).node, "text")!.chars,
    lanes: () => doom.childrenOf(grown.doom, root).map((each) => doom.propOf(each, "name")),
    rowsIn: (team: string) =>
      doom
        .childrenOf(grown.doom, one(`Rows: ${team}`).node.id)
        .map((row) => doom.childrenOf(grown.doom, row.id).map((each) => doom.propOf(each, "name") ?? "")),
    fill: (name: string) => doom.propOf(doom.childrenOf(grown.doom, one(name).node.id)[0]!, "fills")?.[0],
    bandFill: (team: string) => doom.propOf(one(`Lane: ${team} owner`).node, "fills")?.[0],
    shape: (name: string) => doom.propOf(one(name).node, "geometry"),
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const right = (box: Box) => box.x + box.w
const centre = (box: Box) => box.x + box.w / 2
const middle = (box: Box) => box.y + box.h / 2
const bottom = (box: Box) => box.y + box.h
const holds = (outer: Box, inner: Box) =>
  inner.x >= outer.x - 0.01 &&
  inner.y >= outer.y - 0.01 &&
  right(inner) <= right(outer) + 0.01 &&
  bottom(inner) <= bottom(outer) + 0.01

const plan = {
  work: [
    { team: "Stores", work: "Hire crews", start: "2027-01", end: "2027-03" },
    { team: "Stores", work: "Run pilot stores", start: "2027-04", end: "2027-12" },
    { team: "Tech", work: "Build order app", start: "2027-01", end: "2027-06" },
    { team: "Tech", work: "Set up help desk", start: "2027-04", end: "2027-09" },
  ],
  handoffs: [{ team: "Stores", handoff: "Order app ready", date: "2027-06" }],
  period: "quarter",
  focus: "",
}

describe("the workstreams block", () => {
  it("draws the sample with no problems: a header, then one swimlane per team in the order the work names them", () => {
    const chart = drawn({})
    expect(chart.lanes()).toEqual([
      "Header",
      "Lane: Store team",
      "Lane: Logistics team",
      "Lane: Tech team",
      "Lane: Finance team",
    ])
    expect(chart.text("Lane: Logistics team owner")).toBe("Logistics team")
    expect(chart.problems()).toEqual([])
  })

  it("runs every lane the full width, its name in a band at the left, on one shared axis of equal periods", () => {
    const chart = drawn(plan)
    const time = chart.at("Periods")
    const quarter = time.w / 4
    expect(["Period 1", "Period 2", "Period 3", "Period 4"].map(chart.text)).toEqual(["Q1 2027", "Q2", "Q3", "Q4"])
    for (const team of ["Stores", "Tech"]) {
      const lane = chart.at(`Lane: ${team}`)
      expect(lane.x).toBeCloseTo(chart.at("Workstreams").x)
      expect(right(lane)).toBeCloseTo(right(chart.at("Workstreams")))
      expect(chart.at(`Lane: ${team} owner`).x).toBeCloseTo(lane.x)
      expect(right(chart.at(`Lane: ${team} owner`))).toBeLessThan(time.x)
    }
    expect(chart.at("Bar: Hire crews").x).toBeCloseTo(time.x)
    expect(chart.at("Bar: Run pilot stores").x).toBeCloseTo(time.x + quarter)
    expect(chart.at("Bar: Set up help desk").x).toBeCloseTo(time.x + quarter)
    expect(right(chart.at("Bar: Run pilot stores"))).toBeCloseTo(right(time))
    expect(chart.problems()).toEqual([])
  })

  it("keeps each bar inside its team's lane and puts work done at the same time on a second row", () => {
    const chart = drawn(plan)
    for (const [team, bar] of [
      ["Stores", "Hire crews"],
      ["Stores", "Run pilot stores"],
      ["Tech", "Build order app"],
      ["Tech", "Set up help desk"],
    ] as const)
      expect(holds(chart.at(`Lane: ${team} content`), chart.at(`Bar: ${bar}`)), bar).toBe(true)
    expect(chart.at("Bar: Set up help desk").y).toBeGreaterThanOrEqual(bottom(chart.at("Bar: Build order app")))
    expect(chart.at("Bar: Run pilot stores").y).toBeCloseTo(chart.at("Bar: Hire crews").y)
  })

  it("labels a bar inside it, or just after its end on the same row when the bar is shorter than a period", () => {
    const chart = drawn({
      ...plan,
      work: [
        { team: "Stores", work: "Hire crews", start: "2027-01", end: "2027-01" },
        { team: "Stores", work: "Train crews", start: "2027-02", end: "2027-03" },
        { team: "Stores", work: "Run pilot stores", start: "2027-04", end: "2027-12" },
        { team: "Tech", work: "Build order app", start: "2027-01", end: "2027-06" },
      ],
      handoffs: [],
    })
    expect(holds(chart.at("Bar: Run pilot stores"), chart.at("Label: Run pilot stores"))).toBe(true)
    const short = chart.at("Bar: Hire crews")
    const after = chart.at("Label: Hire crews")
    expect(after.x).toBeGreaterThanOrEqual(right(short))
    expect(middle(after)).toBeCloseTo(middle(short), 0)
    expect(holds(chart.at("Lane: Stores content"), after)).toBe(true)
    expect(chart.at("Bar: Train crews").y).toBeGreaterThanOrEqual(bottom(short))
    expect(chart.problems()).toEqual([])
  })

  it("fits six teams of two rows each inside the slide body, and keeps two lanes at their normal height", () => {
    const teams = ["Store team", "Logistics team", "Tech team", "Finance team", "People team", "Legal team"]
    const six = drawn({
      work: teams.flatMap((team) => [
        { team, work: `Plan for ${team}`, start: "2027-01", end: "2027-06" },
        { team, work: `Run for ${team}`, start: "2027-04", end: "2027-12" },
      ]),
      handoffs: [],
    })
    expect(six.problems()).toEqual([])
    expect(six.at("Workstreams").h).toBeLessThanOrEqual(Number(variablesOf(theme, size)["layout.region.body.h"]))
    const two = drawn({ ...plan, handoffs: [] })
    expect(two.at("Lane: Tech").h).toBeCloseTo(six.at("Lane: Tech team").h)
  })

  it("wraps a long team name on whole words inside its lane, and labels a short bar at the axis end before it", () => {
    const team = "Procurement and supplier contracts office"
    const chart = drawn({
      ...plan,
      work: [
        { team, work: "Sign van leases", start: "2027-01", end: "2027-09" },
        { team, work: "Close the books", start: "2027-12", end: "2027-12" },
        plan.work[2],
      ],
      handoffs: [],
    })
    expect(chart.problems()).toEqual([])
    expect(holds(chart.at(`Lane: ${team}`), chart.at(`Lane: ${team} owner`))).toBe(true)
    const bar = chart.at("Bar: Close the books")
    const label = chart.at("Label: Close the books")
    expect(right(label)).toBeLessThanOrEqual(bar.x)
    expect(middle(label)).toBeCloseTo(middle(bar), 0)
    expect(holds(chart.at(`Lane: ${team} content`), label)).toBe(true)
  })

  it("marks a hand-off with a named diamond at the end of its month in the lane that waits for it", () => {
    const chart = drawn(plan)
    const time = chart.at("Periods")
    const marker = chart.at("Marker: Order app ready")
    expect(chart.shape("Marker: Order app ready")).toEqual({ kind: "preset", name: "diamond" })
    expect(centre(marker)).toBeCloseTo(time.x + time.w / 2)
    expect(centre(marker)).toBeCloseTo(right(chart.at("Bar: Build order app")))
    expect(holds(chart.at("Lane: Stores content"), marker)).toBe(true)
    expect(chart.text("Note: Order app ready")).toBe("Order app ready")
    expect(chart.at("Note: Order app ready").x).toBeGreaterThan(right(marker))
    expect(middle(chart.at("Note: Order app ready"))).toBeCloseTo(middle(marker), 0)
  })

  it("lights the team, piece of work or hand-off in focus and mutes the other work", () => {
    const work = drawn({ ...plan, focus: "Build order app" })
    expect(work.fill("Bar: Build order app")).toMatchObject({ color: { var: "accent1" } })
    expect(work.fill("Bar: Hire crews")).toMatchObject({ color: { var: "text" } })
    expect(work.bandFill("Tech")).toMatchObject({ color: { var: "background2" } })
    const team = drawn({ ...plan, focus: "Tech" })
    expect(team.bandFill("Tech")).toMatchObject({ color: { var: "accent1" } })
    expect(team.fill("Bar: Set up help desk")).toMatchObject({ color: { var: "accent1" } })
    expect(team.fill("Bar: Hire crews")).toMatchObject({ color: { var: "text" } })
    expect(team.bandFill("Stores")).toMatchObject({ color: { var: "background2" } })
    expect(drawn(plan).fill("Bar: Hire crews")).toEqual(drawn(plan).fill("Bar: Build order app"))
  })

  it("narrows to the compact form below the regular width, down to the minimum it declares", () => {
    const { minimum, regular } = minimums()
    const compact = drawn({}, { w: minimum })
    expect(compact.form).toBe("compact")
    expect(compact.at("Workstreams").w).toBe(minimum)
    expect(compact.at("Lane: Store team owner").w).toBeLessThan(drawn({}).at("Lane: Store team owner").w)
    expect(compact.problems()).toEqual([])
    expect(drawn({}, { w: regular }).form).toBe("regular")
    expect(compact.minimum).toBe(minimum)
  })

  const seven = ["A", "B", "C", "D", "E", "F", "G"].map((team) => ({
    team: `Team ${team}`,
    work: `Work ${team}`,
    start: "2027-01",
    end: "2027-03",
  }))

  it.each([
    [{ work: [{ ...plan.work[0]!, team: " " }, plan.work[2]] }, "work", "team"],
    [{ work: [{ ...plan.work[0]!, start: "Q1 2027" }, plan.work[2]] }, "work", "2027-03"],
    [{ work: [{ ...plan.work[0]!, start: "2027-08" }, plan.work[2]] }, "work", "before"],
    [{ handoffs: [{ team: "Finance", handoff: "Budget set", date: "2027-03" }] }, "handoffs", "Stores"],
    [{ handoffs: [{ team: "Stores", handoff: "Order app ready", date: "June" }] }, "handoffs", "2027-03"],
    [{ period: "month", work: [plan.work[0], { ...plan.work[2]!, end: "2029-06" }] }, "period", "quarter"],
    [{ focus: "Launch" }, "focus", "Tech"],
  ])("refuses %j, naming %s", (change, field, said) => {
    expect(() => block("workstreams", { ...plan, ...change }, { theme, size })).toThrow(
      expect.objectContaining({ field, message: expect.stringContaining(said) }),
    )
  })

  it("notes one team, seven teams and a plan past twelve periods, and draws them", () => {
    const long = { period: "month", work: [plan.work[0], { ...plan.work[2]!, end: "2028-06" }] }
    expect(drawnNotes("workstreams", {})).toMatchObject({ notes: [], problems: [] })
    for (const [props, field, code, said] of [
      [{ work: [seven[0]] }, "work", "block-form", "Gantt"],
      [{ work: seven }, "work", "block-count", "7 teams"],
      [long, "period", "block-count", "18 months"],
    ] as const)
      expect(drawnNotes("workstreams", { handoffs: [], ...props }), said).toMatchObject({
        notes: [{ field, code, note: expect.stringContaining(said) }],
        problems: [],
      })
  })
})

function minimums() {
  const minimum = blocks().find(({ name }) => name === "workstreams")!.minimum.w
  const regular = Number(variablesOf(theme, size)["layout.region.body.w"])
  return { minimum, regular }
}
