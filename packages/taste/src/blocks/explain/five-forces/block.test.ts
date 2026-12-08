import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"

const name = "five-forces"
const wide = formats.find(({ name }) => name === "wide")!
const standard = formats.find(({ name }) => name === "standard")!
const theme = styles[0]!.theme

const nodesOf = (props: object, format = wide, room: Partial<{ w: number; h: number }> = {}) => {
  const tree = block(name, props, { theme, size: format.size, room })
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [tree] }] })
  return [...grown.doom.nodes.values()]
}

const titles = [
  "Threat of new entrants",
  "Supplier power",
  "Industry rivalry",
  "Buyer power",
  "Threat of substitutes",
] as const
const perimeter = titles.filter((title) => title !== "Industry rivalry")

it("puts all four pressures on the cardinal axes, each with one arrow into rivalry", () => {
  const layers = layersOf(name, theme, wide)
  const rect = (title: (typeof titles)[number]) => layers.find((layer) => layer.name === title)!.box
  const top = rect("Threat of new entrants")
  const left = rect("Supplier power")
  const center = rect("Industry rivalry")
  const right = rect("Buyer power")
  const bottom = rect("Threat of substitutes")
  expect([top.x, center.x, bottom.x]).toEqual([center.x, center.x, center.x])
  expect([left.y, center.y, right.y]).toEqual([center.y, center.y, center.y])
  expect(top.y).toBeLessThan(center.y)
  expect(bottom.y).toBeGreaterThan(center.y)
  expect(left.x).toBeLessThan(center.x)
  expect(right.x).toBeGreaterThan(center.x)
  const linksDrawn = layers.filter(({ name }) => name.startsWith("Pressure from "))
  expect(linksDrawn).toHaveLength(4)
  for (const { box } of linksDrawn) expect(Math.max(box.w, box.h)).toBeCloseTo(48)

  const nodes = nodesOf({})
  const named = new Map(nodes.map((node) => [node.id, doom.propOf(node, "name")]))
  const links = nodes.flatMap((node) => {
    const line = doom.propOf(node, "geometry")
    return line?.kind === "line" && "node" in line.start && "node" in line.end
      ? [{ from: named.get(line.start.node), to: named.get(line.end.node), arrows: line.arrows }]
      : []
  })
  expect(links).toEqual(perimeter.map((from) => ({ from, to: "Industry rivalry", arrows: ["none", "triangle"] })))
})

it("keeps unassessed force positions and calls out the strongest supported rating", () => {
  const nodes = nodesOf({ entrants: "", suppliers: "", substitutes: "" })
  const words = new Map(nodes.map((node) => [doom.propOf(node, "name"), doom.propOf(node, "text")?.chars]))
  expect(words.get("Heading")).toBeTruthy()
  for (const title of ["Threat of new entrants", "Supplier power", "Threat of substitutes"])
    expect(words.get(`${title} rating`)).toBe("To be assessed")
  expect(words.get("Buyer power rating")).toBe("Strong (highest): Low switching costs")
})

it.each(styles)("fits two evidence points for every force in $id at the wide minimum", ({ theme }) => {
  const evidence = {
    entrants: "Scarce airport slots\nCostly aircraft leases",
    suppliers: "Few aircraft makers\nLong order backlogs",
    rivalry: "Overlapping routes\nSimilar schedules",
    buyers: "Low switching costs\nFare comparison sites",
    substitutes: "Direct rail services\nCity-centre stations",
  }
  expect(() => block(name, evidence, { theme, size: wide.size, room: { w: 1580, h: 580 } })).not.toThrow()
})

it("draws two points only in a wide box and refuses more evidence with a property and an alternative", () => {
  const two = "Fare alerts\nNo change fees"
  expect(() => nodesOf({ buyers: two }, wide, { w: 1580, h: 580 })).not.toThrow()
  expect(() => nodesOf({ buyers: two }, standard)).toThrow(/one point per force.*supporting slide/i)
  expect(() => nodesOf({ buyers: two }, wide, { w: 1157, h: 666 })).toThrow(/1580/)
  expect(() => nodesOf({ buyers: `${two}\nThree-way bids` })).toThrow(
    expect.objectContaining({ field: "buyers", message: expect.stringMatching(/one-force evidence slide/) }),
  )
})

it("refuses a moderate rating and asks for a decision based on the driver", () => {
  expect(() => nodesOf({ buyersRating: "moderate" })).toThrow(
    expect.objectContaining({
      field: "buyersRating",
      message: expect.stringMatching(/decide strong or weak from the driver/i),
    }),
  )
})

it("distinguishes the strongest force among the strong assessments", () => {
  const nodes = nodesOf({})
  const words = new Map(nodes.map((node) => [doom.propOf(node, "name"), doom.propOf(node, "text")?.chars]))
  expect(words.get("Supplier power rating")).toBe("Strong: Two aircraft makers")
  expect(words.get("Industry rivalry rating")).toBe("Strong: Overlapping routes")
  expect(words.get("Threat of substitutes rating")).toBe("Weak: Few direct rail routes")
  expect(words.get("Buyer power rating")).toBe("Strong (highest): Low switching costs")
  expect([...words.values()].filter((text) => text?.includes("(highest)"))).toHaveLength(1)
})
