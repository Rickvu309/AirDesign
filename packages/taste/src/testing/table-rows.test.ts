import { expect, it } from "vitest"
import type { LayoutFrame } from "../block-tree.js"
import { tableTestKit, tableViolations } from "./table-rows.js"

const kit = tableTestKit({ name: "inventory" })
const padding = { t: 0, r: 0, b: 0, l: 0 } as const
const columns = [{ fr: 1 }, { fr: 1 }]

function inventory(heading: "grid" | "row", bodyColumns = columns): LayoutFrame {
  return {
    type: "frame",
    name: "Inventory",
    props: { layout: { mode: "column", gap: 0, padding, align: "top-left" } },
    children: [
      {
        type: "frame",
        name: "Labels",
        props: {
          layout:
            heading === "grid"
              ? { mode: "grid", columns, rows: ["hug"], gap: 0, padding }
              : { mode: "row", gap: 0, padding, align: "top-left" },
        },
        children: ["Item", "Stock"].map((text) => kit.part("label", { text }, { sizing: { w: "fill", h: "hug" } })),
      },
      {
        type: "frame",
        name: "Items",
        props: { layout: { mode: "grid", columns: bodyColumns, rows: ["hug", "hug"], gap: 0, padding } },
        children: ["Pins", "20", "Screws", "40"].map((text) => kit.part("cell", { text })),
      },
    ],
  }
}

it.each(["grid", "row"] as const)("rejects a separately built %s heading aligned over a multirow body", (heading) => {
  expect(tableViolations(inventory(heading))).toEqual(["grid (Inventory)"])
})

it("keeps a strip with different column edges separate from a multirow body", () => {
  expect(tableViolations(inventory("row", [{ fr: 2 }, { fr: 1 }]))).toEqual([])
})
