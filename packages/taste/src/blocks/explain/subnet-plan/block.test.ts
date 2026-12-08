import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { vpcRouteTables, vpcSubnets } from "./sample.js"
import { deck, laidBlock } from "../../../testing/laid-block.js"
import { styles } from "../../../variables/index.js"
import { formats } from "../../../variables/index.js"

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
    [{ hub: "Transit gateway", spokes: ["prod-vpc"] }, "use hub-and-spoke-network"],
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
