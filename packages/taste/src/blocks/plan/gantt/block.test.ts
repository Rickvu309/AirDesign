import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Drawn = { readonly name: string; readonly box: Box; readonly node: doom.Node }

function drawn(props: object, room?: { readonly w: number }) {
  const tree = block("gantt", props, { theme, size, ...(room === undefined ? {} : { room }) })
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
  return {
    tree,
    at: (name: string) => one(name).box,
    has: (name: string) => layers.some((layer) => layer.name === name),
    named: (prefix: string) => layers.filter(({ name }) => name.startsWith(prefix)).map(({ name }) => name),
    rows: () =>
      doom
        .childrenOf(grown.doom, one("Gantt").node.id)
        .map((row) => doom.propOf(row, "name"))
        .filter((name) => name !== "Today line"),
    text: (name: string) => doom.propOf(one(name).node, "text")!.chars,
    shape: (name: string) => doom.propOf(one(name).node, "geometry"),
    fill: (name: string) => doom.propOf(doom.childrenOf(grown.doom, one(name).node.id)[0]!, "fills")?.[0],
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const right = (box: Box) => box.x + box.w
const centre = (box: Box) => box.x + box.w / 2
const middle = (box: Box) => box.y + box.h / 2

const pair = {
  tasks: [
    { group: "", task: "Hire store crews", start: "2027-02-01", end: "2027-03-31" },
    { group: "", task: "Train store crews", start: "2027-04-01", end: "2027-04-30" },
  ],
  milestones: [],
  today: "",
}

describe("the gantt block", () => {
  it("puts each task's bar on its days over a calendar of equal months, the end day included", () => {
    const chart = drawn({})
    const time = chart.at("Periods")
    const month = time.w / 6
    expect([1, 2, 3, 4, 5, 6].map((at) => chart.text(`Period ${String(at)}`))).toEqual([
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
    ])
    expect(chart.text("Year: 2027")).toBe("2027")
    expect(chart.at("Year: 2027").y + chart.at("Year: 2027").h).toBeLessThanOrEqual(time.y + 0.01)
    expect(chart.at("Slot: Map current order flow").x).toBeCloseTo(time.x + (3 / 31) * month)
    expect(right(chart.at("Slot: Map current order flow"))).toBeCloseTo(time.x + (1 + 12 / 28) * month)
    expect(right(chart.at("Slot: Measure delivery times"))).toBeCloseTo(time.x + (5 + 25 / 30) * month)
    expect(chart.problems()).toEqual([])
  })

  it("draws no Responsible column when every owner is empty", () => {
    const chart = drawn({ ...pair, tasks: pair.tasks.map((task) => ({ ...task, owner: "" })) })
    expect(chart.has("Responsible")).toBe(false)
    expect(chart.has("Owner: Hire store crews")).toBe(false)
  })

  it("draws one task per row under its group's heading, each group's milestones after its tasks", () => {
    expect(drawn({}).rows()).toEqual([
      "Header",
      "Today",
      "Group: Prepare the pilot",
      "Task: Map current order flow",
      "Task: Choose pilot stores",
      "Task: Hire store crews",
      "Task: Fit store shelving",
      "Milestone: Pilot plan approved",
      "Group: Run the pilot",
      "Task: Train store crews",
      "Task: Launch two-day delivery",
      "Task: Measure delivery times",
      "Milestone: Go/no-go decision made",
    ])
  })

  it("sets names against the calendar at a steady pitch, the name column two fifths of the width", () => {
    const chart = drawn({})
    const names = chart.at("Name cell: Hire store crews")
    expect(names.w / (right(chart.at("Periods")) - names.x)).toBeCloseTo(0.4)
    expect(right(chart.at("Name: Hire store crews"))).toBeLessThan(chart.at("Periods").x)
    expect(right(chart.at("Name: Hire store crews"))).toBeCloseTo(right(chart.at("Name: Pilot plan approved")))
    expect(chart.at("Task: Choose pilot stores").h).toBe(42)
    expect(chart.at("Task: Hire store crews").y).toBeCloseTo(
      chart.at("Task: Choose pilot stores").y + chart.at("Task: Choose pilot stores").h,
    )
    expect(middle(chart.at("Bar: Hire store crews"))).toBeCloseTo(middle(chart.at("Name: Hire store crews")), 0)
  })

  it("marks a milestone with a diamond at the middle of its day and prints the day beside it", () => {
    const chart = drawn({})
    const time = chart.at("Periods")
    const month = time.w / 6
    const marker = chart.at("Marker: Pilot plan approved")
    expect(chart.shape("Marker: Pilot plan approved")).toEqual({ kind: "preset", name: "diamond" })
    expect(centre(marker)).toBeCloseTo(time.x + (2 + 14.5 / 31) * month)
    expect(chart.text("Date: Pilot plan approved")).toBe("15 Mar")
    expect(right(chart.at("Date: Pilot plan approved"))).toBeLessThan(marker.x)
    expect(chart.text("Date: Go/no-go decision made")).toBe("30 Jun")
    expect(right(chart.at("Date: Go/no-go decision made"))).toBeLessThan(chart.at("Marker: Go/no-go decision made").x)
    expect(right(chart.at("Marker: Go/no-go decision made"))).toBeCloseTo(right(time))
  })

  it("draws one labelled line at the status date down every row below the header, and none without one", () => {
    const chart = drawn({})
    const time = chart.at("Periods")
    const at = time.x + (3 + 13.5 / 30) * (time.w / 6)
    expect(chart.text("Today label")).toBe("Today, 14 Apr")
    expect(centre(chart.at("Today label"))).toBeCloseTo(at, 0)
    const line = chart.at("Today rule")
    expect(line.x).toBeCloseTo(at)
    expect(line.y).toBeCloseTo(chart.at("Today").y + chart.at("Today").h)
    expect(line.y + line.h).toBeCloseTo(chart.at("Gantt").y + chart.at("Gantt").h)
    const quiet = drawn({ today: "" })
    expect(quiet.has("Today")).toBe(false)
    expect(quiet.has("Today rule")).toBe(false)
  })

  it("draws two ungrouped tasks at the normal pitch with no heading, and does not stretch them", () => {
    const chart = drawn(pair)
    expect(chart.rows()).toEqual(["Header", "Task: Hire store crews", "Task: Train store crews"])
    expect(chart.at("Task: Hire store crews").h).toBe(42)
    expect(chart.problems()).toEqual([])
  })

  it("wraps a long name into a taller row and keeps its bar on the first line", () => {
    const long = "Agree the two-day delivery promise with every pilot store's manager and the logistics partner"
    const chart = drawn({ ...pair, tasks: [{ ...pair.tasks[0]!, task: long }, pair.tasks[1]!] })
    const row = chart.at(`Task: ${long.slice(0, 60).trim()}`)
    expect(row.h).toBeGreaterThan(60)
    expect(chart.at(`Slot: ${long.slice(0, 60).trim()}`).y).toBeCloseTo(row.y)
    expect(chart.at(`Slot: ${long.slice(0, 60).trim()}`).h).toBe(42)
    expect(chart.problems()).toEqual([])
  })

  it("fades an estimated end and says the end is an estimate", () => {
    const chart = drawn({ ...pair, tasks: [{ ...pair.tasks[0]!, end: "~2027-03-31" }, pair.tasks[1]!] })
    expect(chart.fill("Bar: Hire store crews")).toMatchObject({ kind: "gradient" })
    expect(chart.fill("Bar: Train store crews")).toMatchObject({ kind: "solid" })
    expect(chart.text("Estimate: Hire store crews")).toBe("Estimated end")
    expect(right(chart.at("Slot: Hire store crews"))).toBeCloseTo(chart.at("Slot: Train store crews").x)
  })

  it("counts quarters under their years when the plan runs past twelve months", () => {
    const chart = drawn({
      ...pair,
      tasks: [
        { group: "", task: "Open in Benelux", start: "2027-07-01", end: "2027-12-31" },
        { group: "", task: "Open in Germany", start: "2028-01-03", end: "2028-09-29" },
      ],
    })
    expect([1, 2, 3, 4, 5].map((at) => chart.text(`Period ${String(at)}`))).toEqual(["Q3", "Q4", "Q1", "Q2", "Q3"])
    expect(chart.has("Period 6")).toBe(false)
    expect(chart.at("Year: 2028").x).toBeCloseTo(chart.at("Period 3").x)
    expect(chart.problems()).toEqual([])
  })

  it("adds a Responsible column outside the calendar when tasks have owners, keeping the name share", () => {
    const chart = drawn({
      ...pair,
      tasks: [
        { ...pair.tasks[0]!, owner: "Jonas" },
        { ...pair.tasks[1]!, owner: "" },
      ],
    })
    expect(chart.text("Responsible")).toBe("Responsible")
    expect(chart.text("Owner: Hire store crews")).toBe("Jonas")
    expect(chart.has("Owner: Train store crews")).toBe(false)
    expect(chart.at("Owner: Hire store crews").x).toBeGreaterThan(right(chart.at("Periods")))
    const names = chart.at("Name cell: Hire store crews")
    expect(names.w / (right(chart.at("Periods")) - names.x)).toBeCloseTo(0.4)
    expect(chart.problems()).toEqual([])
  })

  it("tightens the pitch so fifteen tasks in two groups fit the slide's body", () => {
    const tasks = Array.from({ length: 15 }, (_, at) => ({
      group: at < 8 ? "Prepare the pilot" : "Run the pilot",
      task: `Run store check ${String(at + 1)}`,
      start: "2027-01-04",
      end: "2027-02-12",
    }))
    const chart = drawn({ tasks, milestones: [], today: "" })
    expect(chart.tree.props).toMatchObject({ origin: { form: "dense" } })
    expect(chart.at("Gantt").h).toBeLessThanOrEqual(680)
    expect(chart.at("Task: Run store check 2").h / 24).toBeGreaterThanOrEqual(1.4)
    expect(chart.problems()).toEqual([])
  })

  it("lights the task in focus and mutes the rest", () => {
    const chart = drawn({ focus: "Hire store crews" })
    expect(chart.fill("Bar: Hire store crews")).toMatchObject({ color: { var: "accent1" } })
    expect(chart.fill("Bar: Train store crews")).toMatchObject({ color: { var: "text" } })
  })

  const sixteen = Array.from({ length: 16 }, (_, at) => ({ ...pair.tasks[0]!, task: `Task ${String(at + 1)}` }))
  it.each([
    [{ tasks: [{ ...pair.tasks[0]!, start: "2027-02" }] }, "tasks", "2027-03-15"],
    [{ tasks: [{ ...pair.tasks[0]!, start: "2027-02-30" }] }, "tasks", "2027-03-15"],
    [{ tasks: [{ ...pair.tasks[0]!, start: "2027-04-01" }] }, "tasks", "before it starts"],
    [{ tasks: [{ ...pair.tasks[0]!, group: "Prepare" }, pair.tasks[1]!] }, "tasks", "every task a group"],
    [{ milestones: [{ group: "Launch", milestone: "Go", date: "2027-03-01" }] }, "milestones", "Launch"],
    [{ tasks: [{ ...pair.tasks[0]!, end: "2040-12-31" }] }, "tasks", "half-years"],
    [{ today: "14 April" }, "today", "2027-03-15"],
    [{ focus: "Launch" }, "focus", "Hire store crews"],
  ])("refuses %j, naming %s", (change, field, said) => {
    expect(() => block("gantt", { ...pair, ...change }, { theme, size })).toThrow(
      expect.objectContaining({ field, message: expect.stringContaining(said) }),
    )
  })

  it("notes a sixteenth task and a plan past twelve quarters, and draws them, in half-years once quarters stop fitting", () => {
    const until = (end: string) => ({ ...pair, tasks: [{ ...pair.tasks[0]!, end }, pair.tasks[1]!] })
    for (const [props, said] of [
      [{ tasks: sixteen, milestones: [], today: "" }, "16 tasks"],
      [until("2031-12-31"), "20 quarters"],
      [until("2035-12-31"), "36 quarters"],
    ] as const)
      expect(drawnNotes("gantt", props), said).toMatchObject({
        notes: [{ field: "tasks", code: "block-count", note: expect.stringContaining(said) }],
        problems: [],
      })
    expect(drawn(until("2031-12-31")).text("Period 4")).toBe("Q4")
    expect(drawn(until("2035-12-31")).text("Period 4")).toBe("H2")
  })
})
