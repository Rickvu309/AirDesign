import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { vpcRouteTables, vpcSubnets } from "./sample.js"
import { deck, laidBlock } from "../../../testing/laid-block.js"
import { styles } from "../../../variables/index.js"
import { formats } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

describe("subnet-plan", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws the eu-west-1 sample in ${id} at ${format.name} without a problem`, () => {
        const { problems, names } = laidBlock("subnet-plan", {}, { theme, size: format.size })
        expect(problems).toEqual([])
        expect(names).toContain("Amazon virtual private cloud prod-vpc, 10.0.0.0/16")
        expect(names.filter((name) => name.startsWith("Subnet: ") && !name.endsWith("route table"))).toHaveLength(9)
      })

  it("draws every cell the same size whatever its prefix", () => {
    const { boxes } = laidBlock("subnet-plan", {})
    const sizes = vpcSubnets.map(({ name }) => boxes.get(`Subnet: ${name}`)!)
    expect(new Set(sizes.map(({ w, h }) => `${String(w)}x${String(h)}`)).size).toBe(1)
  })

  const without = (field: string) => vpcSubnets.map((subnet) => ({ ...subnet, [field]: "" }))
  it.each([
    [{ areas: [{ name: "Public", value: 256 }] }, "use treemap"],
    [{ subnets: without("cidr") }, "use treemap"],
    [{ hub: "Transit gateway", spokes: ["prod-vpc"] }, "network topology: draw it as a diagram"],
    [{ subnets: without("zone") }, "place public-1a in one availability zone and one tier"],
    [{ subnets: without("routeTable") }, "give public-1a its route table"],
    [{ subnets: [{ ...vpcSubnets[0]!, cidr: "10.1.0.0/24" }] }, "outside the VPC range"],
    [{ subnets: [vpcSubnets[0]!, { ...vpcSubnets[1]!, cidr: "10.0.0.0/23" }] }, "overlaps another subnet"],
    [
      {
        subnets: vpcSubnets,
        routeTables: [{ name: "public", routes: ["0.0.0.0/0 to NAT gateway"] }, ...vpcRouteTables.slice(1)],
      },
      "needs its default route to an internet gateway",
    ],
    [{ subnets: vpcSubnets.slice(0, 3), routeTables: vpcRouteTables }, "no subnet uses private-1b"],
  ])("refuses %j", (props, note) => {
    expect(() => block("subnet-plan", props, deck)).toThrow(note)
  })

  it("associates subnets without a table to the main table", () => {
    const subnets = vpcSubnets.filter(({ tier }) => tier === "Public").map((subnet) => ({ ...subnet, routeTable: "" }))
    const routeTables = [{ name: "public", routes: ["0.0.0.0/0 to internet gateway"], main: true }]
    const { problems, names } = laidBlock("subnet-plan", { tiers: ["Public"], subnets, routeTables })
    expect(problems).toEqual([])
    expect(names).toContain("Route table: public")
  })
})

const gridOf = (zones: number, tiers: number, routes = 1) => {
  const count = (most: number) => Array.from({ length: most }, (_, at) => at + 1)
  return {
    title: "",
    range: "10.0.0.0/8",
    zones: count(zones).map((at) => `az-${String(at)}`),
    tiers: count(tiers).map((at) => `Tier ${String(at)}`),
    subnets: count(zones).flatMap((zone) =>
      count(tiers).map((tier) => ({
        name: `net-${String(zone)}-${String(tier)}`,
        zone: `az-${String(zone)}`,
        tier: `Tier ${String(tier)}`,
        cidr: `10.${String(zone)}.${String(tier)}.0/24`,
        routeTable: `table ${String(tier)}`,
      })),
    ),
    routeTables: count(tiers).map((tier) => ({
      name: `table ${String(tier)}`,
      routes: count(routes).map((at) => `10.${String(at)}.0.0/16 to gateway-${String(at)}`),
    })),
  }
}

it("notes more zones, tiers and routes than a plan reads well with", () => {
  expect(notedDraw("subnet-plan", {}).notes).toEqual([])
  const wide = notedDraw("subnet-plan", gridOf(6, 2))
  expect(wide).toMatchObject({ refused: undefined, problems: [] })
  expect(wide.notes).toEqual([{ field: "zones", code: "block-count", note: expect.stringContaining("6 zones") }])
  const tall = notedDraw("subnet-plan", gridOf(3, 6))
  expect(tall.notes.map(({ field }) => field)).toEqual(["tiers", "routeTables"])
  expect(tall.refused).toMatch(/^box: .*px of height/)
  expect(notedDraw("subnet-plan", gridOf(2, 1, 3)).notes[0]).toMatchObject({
    field: "routeTables",
    note: expect.stringContaining('3 routes in "table 1"'),
  })
})
