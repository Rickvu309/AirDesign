import { describe, expect, it } from "vitest"

import { partNamesOf, type TemplateNode } from "../tree/index.js"
import { kitFor, parts } from "../parts/index.js"
import { digest } from "./cards.js"
import { partSamples } from "./part-samples/index.js"
import { unitUses } from "./unit-reach.js"
import { drawUnit, looks, samplesOf, units } from "./units.js"

const look = looks().find(({ id }) => id === "consulting.wide")!

const drawnOnce = () =>
  units().map((unit) => [unit.id, digest(samplesOf(unit).map((sample) => drawUnit(unit, look, sample).data))])

const holds = (node: TemplateNode, part: string): boolean =>
  partNamesOf(node).includes(part) || (node.children ?? []).some((child) => holds(child, part))

const withoutThePart: Readonly<Record<string, string>> = {
  "header-row": "its samples draw the header row by hand",
  "tick-box": "its samples scale a copy of the mark",
}

describe("units", () => {
  it("lists every block, part, kit piece and slide start, each part with samples", () => {
    const all = units()
    expect([...new Set(all.map(({ kind }) => kind))].sort()).toEqual(["block", "kit", "part", "start"])
    expect(all.filter(({ kind }) => kind === "part").map(({ name }) => name)).toEqual(parts.map(({ name }) => name))
    expect(parts.filter(({ name }) => partSamples[name] === undefined)).toEqual([])
    expect(looks()).toHaveLength(32)
  })

  it("draws the same data twice", { timeout: 120_000 }, () => {
    expect(drawnOnce()).toEqual(drawnOnce())
  })

  it.each(parts.map(({ name }) => name))("each sample of %s holds the part, except an empty text case", (name) => {
    const samples = partSamples[name]!(kitFor({ name: "Sample" }))
    const missing = samples.filter(({ node, hard }) => hard !== "Empty text" && !holds(node as TemplateNode, name))
    expect(missing.length === 0 ? undefined : withoutThePart[name]).toBe(withoutThePart[name])
  })

  it("maps the parts a block places", { timeout: 120_000 }, () => {
    const { parts: placed } = unitUses([look])
    expect([...(placed.get("block/column") ?? [])]).toEqual(expect.arrayContaining(["bar", "value-axis", "label"]))
    expect([...(placed.get("part/value-axis") ?? [])]).toContain("value-axis")
  })
})
