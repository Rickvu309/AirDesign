import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Drawn = { readonly name: string; readonly box: Box; readonly node: doom.Node }

function drawn(props: object) {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("roadmap", props, { theme, size })] }] })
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
    at: (name: string) => one(name).box,
    has: (name: string) => layers.some((layer) => layer.name === name),
    text: (name: string) => doom.propOf(one(name).node, "text")!.chars,
    align: (name: string) => doom.propOf(one(name).node, "text")!.paras.map((para) => para.align ?? "left"),
    fill: (name: string) => doom.propOf(doom.childrenOf(grown.doom, one(name).node.id)[0]!, "fills")?.[0],
    inside: (outer: string, inner: string) => {
      const [a, b] = [one(outer).box, one(inner).box]
      return b.x >= a.x - 0.01 && b.y >= a.y - 0.01 && b.x + b.w <= a.x + a.w + 0.01 && b.y + b.h <= a.y + a.h + 0.01
    },
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const plan = {
  themes: ["Open stores", "Grow online"],
  items: [
    { theme: "Open stores", label: "Pilot", start: "2027-01", end: "2027-06" },
    { theme: "Open stores", label: "Roll out", start: "2027-07", end: "2027-12" },
    { theme: "Grow online", label: "New app", start: "2027-04", end: "2027-09" },
    { theme: "Grow online", label: "Click and collect", start: "2027-07", end: "2027-12" },
  ],
  milestones: [{ label: "Pilot review", date: "2027-06" }],
  period: "quarter",
  focus: "",
}

const streams = ["Stores", "Online", "Delivery", "Costs", "People", "Data", "Brand", "Finance"]
const crowded = {
  themes: streams,
  items: streams.flatMap((theme) =>
    ["Plan", "Build", "Run"].map((step) => ({
      theme,
      label: `${step} ${theme}`,
      start: "2027-01",
      end: "2027-12",
    })),
  ),
  milestones: [],
}

const right = (box: Box) => box.x + box.w
const centre = (box: Box) => box.x + box.w / 2

describe("the roadmap block", () => {
  it("puts each item on its months, so a bar's ends follow elapsed time from the first period", () => {
    const map = drawn(plan)
    const time = map.at("Periods")
    const month = time.w / 12
    expect(map.at("Bar: Pilot").x).toBeCloseTo(time.x)
    expect(map.at("Bar: Roll out").x).toBeCloseTo(time.x + 6 * month)
    expect(map.at("Bar: New app").x).toBeCloseTo(time.x + 3 * month)
    expect(right(map.at("Bar: Roll out"))).toBeCloseTo(right(time))
    expect(right(map.at("Bar: New app"))).toBeCloseTo(time.x + 9 * month)
    expect(map.problems()).toEqual([])
  })

  it("names each quarter once, with its year at the first period and each new year", () => {
    const map = drawn({
      ...plan,
      items: [{ theme: "Open stores", label: "Pilot", start: "2027-07", end: "2028-03" }],
      themes: ["Open stores"],
      milestones: [],
    })
    expect([1, 2, 3].map((at) => map.text(`Period ${String(at)}`))).toEqual(["Q3 2027", "Q4", "Q1 2028"])
    expect(map.has("Period 4")).toBe(false)
    const time = map.at("Periods")
    expect(centre(map.at("Period 2"))).toBeCloseTo(time.x + time.w / 2)
  })

  it("keeps a sequence on one row and gives overlapping work its own row inside its theme", () => {
    const map = drawn(plan)
    expect(map.at("Bar: Roll out").y).toBeCloseTo(map.at("Bar: Pilot").y)
    expect(map.at("Bar: Click and collect").y).toBeGreaterThanOrEqual(
      map.at("Bar: New app").y + map.at("Bar: New app").h,
    )
    expect(map.inside("Band: Open stores", "Bar: Roll out")).toBe(true)
    expect(map.inside("Band: Grow online", "Bar: Click and collect")).toBe(true)
    expect(map.inside("Band: Open stores", "Name: Open stores")).toBe(true)
    expect(map.text("Name: Grow online")).toBe("Grow online")
    expect(map.text("Label: Click and collect")).toBe("Click and collect")
    expect(map.inside("Band: Grow online", "Label: Click and collect")).toBe(true)
  })

  it("sets each theme's name against the timeline, so the names share a right edge", () => {
    const map = drawn(plan)
    expect([map.align("Name: Open stores"), map.align("Name: Grow online"), map.align("Milestones name")]).toEqual([
      ["right"],
      ["right"],
      ["right"],
    ])
    expect(right(map.at("Name: Open stores"))).toBeCloseTo(right(map.at("Name: Grow online")))
    expect(right(map.at("Name: Open stores"))).toBeLessThan(map.at("Periods").x)
  })

  it("puts a short item's name beside its bar in a period of room, and keeps the next item clear of it", () => {
    const map = drawn({
      ...plan,
      items: [
        { theme: "Open stores", label: "Kick-off with every region", start: "2027-01", end: "2027-01" },
        { theme: "Open stores", label: "Pilot", start: "2027-02", end: "2027-06" },
        { theme: "Grow online", label: "New app", start: "2027-04", end: "2027-12" },
      ],
    })
    const month = map.at("Periods").w / 12
    expect(map.at("Item: Kick-off with every region").x).toBeCloseTo(right(map.at("Bar: Kick-off with every region")))
    expect(map.at("Item: Kick-off with every region").w).toBeCloseTo(3 * month)
    expect(map.at("Item: New app").x).toBeCloseTo(map.at("Bar: New app").x)
    expect(map.at("Bar: Pilot").y).toBeGreaterThanOrEqual(
      map.at("Bar: Kick-off with every region").y + map.at("Bar: Kick-off with every region").h,
    )
    expect(map.problems()).toEqual([])
  })

  it("marks each milestone at the middle of its month on a track below the themes, its name under it", () => {
    const map = drawn(plan)
    const time = map.at("Periods")
    const marker = map.at("Marker: Pilot review")
    expect(centre(marker)).toBeCloseTo(time.x + 5.5 * (time.w / 12))
    expect(marker.y).toBeGreaterThan(map.at("Band: Grow online").y + map.at("Band: Grow online").h)
    expect(centre(map.at("Note: Pilot review"))).toBeCloseTo(centre(marker))
    expect(map.at("Note: Pilot review").y).toBeGreaterThanOrEqual(marker.y + marker.h)
    expect(map.text("Note: Pilot review")).toBe("Pilot review")
    expect(drawn({ ...plan, milestones: [] }).has("Milestones")).toBe(false)
  })

  it("lights the item in focus and mutes the rest", () => {
    const map = drawn({ ...plan, focus: "New app" })
    expect(map.fill("Bar: New app")).toMatchObject({ color: { var: "accent1" } })
    expect(map.fill("Bar: Pilot")).toMatchObject({ color: { var: "text" } })
    expect(map.fill("Bar: Pilot")).not.toEqual(map.fill("Bar: New app"))
    expect(drawn(plan).fill("Bar: Pilot")).toEqual(drawn(plan).fill("Bar: New app"))
  })

  it.each([
    [{ items: [{ theme: "Stores", label: "Pilot", start: "2027-01", end: "2027-03" }] }, "items", "Stores"],
    [{ items: [{ ...plan.items[0]!, start: "Q1 2027" }, plan.items[2]!] }, "items", "2027-03"],
    [{ items: [{ ...plan.items[0]!, start: "2027-08" }, plan.items[2]!] }, "items", "before"],
    [{ themes: ["Open stores", "Grow online", "People"] }, "themes", "People"],
    [{ period: "month", items: [{ ...plan.items[0]!, end: "2029-06" }, plan.items[2]!] }, "period", "quarter"],
    [{ focus: "Launch" }, "focus", "Pilot"],
    [crowded, "box", "delivery themes"],
  ])("refuses %j, naming %s", (change, field, said) => {
    expect(() => block("roadmap", { ...plan, ...change }, { theme, size })).toThrow(
      expect.objectContaining({ field, message: expect.stringContaining(said) }),
    )
  })

  it("notes a plan past twelve periods and draws it", () => {
    const monthly = (end: string) => ({
      ...plan,
      period: "month",
      items: [{ ...plan.items[0]!, end }, plan.items[2]!],
    })
    expect(drawnNotes("roadmap", monthly("2027-12"))).toMatchObject({ notes: [], problems: [] })
    for (const [end, said] of [
      ["2028-06", "18 months"],
      ["2028-12", "24 months"],
    ] as const)
      expect(drawnNotes("roadmap", monthly(end)), said).toMatchObject({
        notes: [{ field: "period", code: "block-count", note: expect.stringContaining(said) }],
        problems: [],
      })
  })
})
