import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { azureLayers } from "./sample.js"
import { deck, laidBlock } from "../../../testing/laid-block.js"
import { styles } from "../../../variables/index.js"
import { formats } from "../../../variables/index.js"

describe("shared-responsibility", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws the Azure sample in ${id} at ${format.name} without a problem`, () => {
        const { problems, names } = laidBlock("shared-responsibility", {}, { theme, size: format.size })
        expect(problems).toEqual([])
        expect(names.filter((name) => name.startsWith("Owner: "))).toHaveLength(azureLayers.length * 3)
        expect(names).toContain("Boundary step: 1")
      })

  it("steps the boundary down under the lowest layer the customer still shares", () => {
    const { boxes } = laidBlock("shared-responsibility", {})
    const ys = [1, 2, 3].map((at) => boxes.get(`Boundary: ${String(at)}`)!.y)
    expect(ys[0]).toBeGreaterThan(ys[1]!)
    expect(ys[1]).toBeGreaterThan(ys[2]!)
    expect(boxes.get("Boundary: 1")!.y).toBeGreaterThan(boxes.get("Owner: Operating system in IaaS")!.y)
  })

  it.each([
    [{ features: ["Backups"], ticks: [[true]] }, "use feature-matrix"],
    [{ owners: [{ duty: "Patching", owner: "Customer" }] }, "use owners-table"],
    [{ tenants: ["Contoso"] }, "use tenancy-model"],
    [{ layers: ["Customer data", "Applications"] }, "use owners-table"],
    [{ layers: [{ name: "Customer data" }, { name: "Applications" }] }, "one owner for each of the 3 models"],
    [{ layers: [{ name: "Customer data", owners: [true, false, true] }] }, "use feature-matrix"],
    [
      {
        layers: [
          { name: "Operating system", owners: ["customer", "provider", "provider"] },
          { name: "Applications", owners: ["customer", "shared", "shared"] },
        ],
      },
      "sits above customer layers",
    ],
    [{ layers: [] }, "give at least two layers"],
  ])("refuses %j", (props, note) => {
    expect(() => block("shared-responsibility", props, deck)).toThrow(note)
  })
})
