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
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("milestones", props, { theme, size })] }],
  })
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
    fill: (name: string) => doom.propOf(one(name).node, "fills")?.[0],
    outline: (name: string) => doom.propOf(one(name).node, "strokes")?.[0],
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const dates = [
  { date: "2026-11", label: "Plan approved", state: "done" },
  { date: "2027-03", label: "First Nordic store opens", state: "planned" },
  { date: "2027-06", label: "Pilot review", state: "planned" },
  { date: "2027-09", label: "40 stores open in Benelux", state: "planned" },
  { date: "2027-12", label: "Board decides on Germany", state: "planned" },
  { date: "2028-06", label: "First German store opens", state: "planned" },
]
const plan = { milestones: dates, focus: "" }
const months = [0, 4, 7, 10, 13, 19]

const centre = (box: Box) => box.x + box.w / 2
const right = (box: Box) => box.x + box.w
const bottom = (box: Box) => box.y + box.h

describe("the milestones block", () => {
  it("sets every marker on one track in date order, spaced by elapsed time", () => {
    const map = drawn(plan)
    const track = map.at("Track")
    const span = months.at(-1)!
    for (const [at, month] of months.entries()) {
      const marker = map.at(`Marker: ${dates[at]!.label}`)
      const along = track.x + (month / span) * track.w
      const place = at === 0 ? marker.x : at === months.length - 1 ? right(marker) : centre(marker)
      expect(place, dates[at]!.label).toBeCloseTo(along)
      expect(marker.y + marker.h / 2, dates[at]!.label).toBeCloseTo(track.y + track.h / 2)
    }
    expect(map.at("Track").w).toBeCloseTo(map.at("Milestones").w)
    expect(map.problems()).toEqual([])
  })

  it("prints each date with its year beside its name, the date nearest the track", () => {
    const map = drawn(plan)
    expect([
      map.text("Date: Plan approved"),
      map.text("Date: Pilot review"),
      map.text("Date: First German store opens"),
    ]).toEqual(["Nov 2026", "Jun 2027", "Jun 2028"])
    expect(map.text("Name: 40 stores open in Benelux")).toBe("40 stores open in Benelux")
    expect(bottom(map.at("Date: Plan approved"))).toBeLessThanOrEqual(map.at("Track").y)
    expect(map.at("Date: Plan approved").y).toBeGreaterThanOrEqual(bottom(map.at("Name: Plan approved")))
    expect(map.at("Date: First Nordic store opens").y).toBeGreaterThanOrEqual(bottom(map.at("Track")))
    expect(bottom(map.at("Date: First Nordic store opens"))).toBeLessThanOrEqual(
      map.at("Name: First Nordic store opens").y,
    )
    expect(centre(map.at("Date: Pilot review"))).toBeCloseTo(centre(map.at("Marker: Pilot review")))
    expect(map.at("Date: Plan approved").x).toBeCloseTo(map.at("Marker: Plan approved").x)
    expect(right(map.at("Date: First German store opens"))).toBeCloseTo(
      right(map.at("Marker: First German store opens")),
    )
    expect([
      map.align("Date: Plan approved"),
      map.align("Name: Pilot review"),
      map.align("Name: First German store opens"),
    ]).toEqual([["left"], ["center"], ["right"]])
  })

  it("alternates the labels above and below the track once the dates crowd, and keeps two on one side", () => {
    const map = drawn(plan)
    expect(bottom(map.at("Words: Plan approved"))).toBeLessThanOrEqual(map.at("Markers").y)
    expect(map.at("Words: First Nordic store opens").y).toBeGreaterThanOrEqual(bottom(map.at("Markers")))
    expect(bottom(map.at("Words: Pilot review"))).toBeLessThanOrEqual(map.at("Markers").y)
    const pair = drawn({ milestones: [dates[0]!, dates[5]!] })
    expect(bottom(pair.at("Words: Plan approved"))).toBeLessThanOrEqual(pair.at("Markers").y)
    expect(bottom(pair.at("Words: First German store opens"))).toBeLessThanOrEqual(pair.at("Markers").y)
    expect(pair.has("Below")).toBe(false)
    expect(pair.problems()).toEqual([])
  })

  it("keeps the labels of five evenly spaced milestones on one side", () => {
    const map = drawn({
      milestones: ["2027-01", "2027-04", "2027-07", "2027-10", "2028-01"].map((date, at) => ({
        date,
        label: `Gate ${String(at + 1)} is passed`,
        state: "planned",
      })),
    })
    expect(map.has("Below")).toBe(false)
    expect(map.problems()).toEqual([])
  })

  it("sets a milestone that is done apart from the planned ones, and only when the plan mixes them", () => {
    const map = drawn(plan)
    expect(map.fill("Marker: Plan approved")).toMatchObject({ color: { var: "text" } })
    expect(map.outline("Marker: Plan approved")).toBeUndefined()
    expect(map.outline("Marker: First Nordic store opens")).toMatchObject({ color: { var: "text" } })
    expect(map.fill("Marker: First Nordic store opens")).toMatchObject({ color: { var: "background" } })
    const planned = drawn({ milestones: dates.map((each) => ({ ...each, state: "planned" })) })
    expect(planned.fill("Marker: Plan approved")).toEqual(map.fill("Marker: Plan approved"))
    expect(planned.outline("Marker: First Nordic store opens")).toBeUndefined()
  })

  it("places a milestone with no date yet between its neighbours and says the date is to be confirmed", () => {
    const map = drawn({
      milestones: [dates[0]!, { date: "", label: "Supplier chosen", state: "planned" }, dates[5]!],
    })
    expect(map.text("Date: Supplier chosen")).toBe("Date to be confirmed")
    expect(centre(map.at("Marker: Supplier chosen"))).toBeCloseTo(centre(map.at("Track")))
    expect(map.problems()).toEqual([])
  })

  it("reads a quarter as a date and prints it as a quarter", () => {
    const map = drawn({
      milestones: [dates[0]!, { date: "2027-Q3", label: "Benelux opens", state: "planned" }, dates[5]!],
    })
    expect(map.text("Date: Benelux opens")).toBe("Q3 2027")
    const track = map.at("Track")
    expect(centre(map.at("Marker: Benelux opens"))).toBeCloseTo(track.x + (9 / 19) * track.w)
  })

  it("lights the milestone in focus and mutes the rest", () => {
    const map = drawn({ ...plan, focus: "Pilot review" })
    expect(map.outline("Marker: Pilot review")).toMatchObject({ color: { var: "accent1" } })
    expect(map.fill("Marker: Plan approved")).toMatchObject({ color: { var: "text2" } })
    expect(drawn(plan).fill("Marker: Plan approved")).not.toEqual(map.fill("Marker: Plan approved"))
    const met = drawn({ ...plan, focus: "Plan approved" })
    expect(met.fill("Marker: Plan approved")).toMatchObject({ color: { var: "accent1" } })
  })

  it.each([
    [{ milestones: [{ date: "March 2027", label: "Pilot", state: "planned" }, dates[5]!] }, "milestones", "2027-03"],
    [{ milestones: [dates[2]!, dates[1]!] }, "milestones", "date order"],
    [{ milestones: [dates[1]!, { ...dates[2]!, date: "2027-03" }] }, "milestones", "date order"],
    [{ milestones: [dates[0]!, { date: "", label: "Later", state: "planned" }] }, "milestones", "two dated"],
    [
      { milestones: [dates[0]!, dates[1]!, { date: "", label: "Later", state: "planned" }] },
      "milestones",
      "between two dated",
    ],
    [{ milestones: [{ ...dates[0]!, state: "shipped" }, dates[5]!] }, "milestones", "done or planned"],
    [{ focus: "Pilot" }, "focus", "Pilot review"],
  ])("refuses %j, naming %s", (change, field, said) => {
    expect(() => block("milestones", { ...plan, ...change }, { theme, size })).toThrow(
      expect.objectContaining({ field, message: expect.stringContaining(said) }),
    )
  })

  it("notes a thirteenth milestone and draws it", () => {
    const monthly = (count: number) =>
      Array.from({ length: count }, (_, at) => ({
        date: `${String(2027 + Math.floor(at / 12))}-${String((at % 12) + 1).padStart(2, "0")}`,
        label: `Store ${String(at + 1)}`,
        state: "planned",
      }))
    expect(drawnNotes("milestones", { milestones: monthly(12) })).toMatchObject({ notes: [], problems: [] })
    expect(drawnNotes("milestones", { milestones: monthly(13) })).toMatchObject({
      notes: [{ field: "milestones", code: "block-count", note: expect.stringContaining("13 milestones") }],
      problems: [],
    })
  })
})
