import type { TreeNode } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { BlockPropertyError } from "./block-props.js"
import { block, formats, style } from "./index.js"

const { theme } = style("consulting")!
const { size } = formats[0]!

const built = (name: string, props: object) => block(name, props, { theme, size })

function words(tree: TreeNode): readonly string[] {
  const props = tree.props as { readonly text?: { readonly chars?: string } } | undefined
  const own = props?.text?.chars === undefined ? [] : [props.text.chars]
  return [...own, ...(tree.children ?? []).flatMap(words)]
}

function refusal(name: string, props: object) {
  try {
    built(name, props)
  } catch (error) {
    return error
  }
  throw new Error(`${name} drew ${JSON.stringify(props)}`)
}

describe("numbers a chart prints", () => {
  it("drop the float noise left by an agent's arithmetic", () => {
    const labels = words(
      built("bar", {
        rows: [
          ["Alpha", 12.3 * 3],
          ["Beta", 12],
          ["Gamma", 0.1 + 0.2],
        ],
        focus: "",
      }),
    )
    expect(labels).toEqual(expect.arrayContaining(["36.9", "12.0", "0.3"]))
  })

  it("keep the places of a small value written with an exponent", () => {
    const labels = words(
      built("bar", {
        rows: [
          ["Alpha", 1.5e-7],
          ["Beta", 2.5e-7],
          ["Gamma", 3e-7],
        ],
        focus: "",
      }),
    )
    expect(labels).toEqual(expect.arrayContaining(["0.00000015", "0.00000025", "0.00000030"]))
  })
})

describe("values a chart cannot draw", () => {
  it("are refused by field when a value is beyond the plot scale, asking for a larger unit", () => {
    const huge = refusal("bar", { rows: [["Vietnam", 1.15e16]], focus: "" })
    expect(huge).toBeInstanceOf(BlockPropertyError)
    expect(huge).toMatchObject({ field: "rows", message: expect.stringMatching(/unit/u) })
    const line = refusal("line", { series: [["Revenue", [1, 2e16, 3, 4, 5, 6, 7, 8]]], focus: "" })
    expect(line).toMatchObject({ field: "series", message: expect.stringMatching(/unit/u) })
  })

  it("are refused by field when a value is too small to print, asking for another unit", () => {
    for (const tiny of [1e-101, 1e-30])
      expect(
        refusal("bar", {
          rows: [
            ["A", tiny],
            ["B", 2],
          ],
          focus: "",
        }),
      ).toMatchObject({
        field: "rows",
        message: expect.stringMatching(/unit/u),
      })
  })

  it("are refused by field when the axis built around them passes the plot scale", () => {
    const columns = [["Revenue, $M", [412, 455, 398, 486, 571, 634, 702, 768].map((value) => value * 1e12)]]
    expect(refusal("column-with-line", { columns })).toMatchObject({
      field: "columns",
      message: expect.stringMatching(/unit/u),
    })
  })

  it("are refused by field when one series has no value at all", () => {
    expect(
      refusal("bump-chart", {
        rows: [
          ["App", [null, null, null, null, null]],
          ["Website", [2, 1, 1, 2, 2]],
          ["Phone", [1, 2, 3, 3, 3]],
        ],
        focus: [],
      }),
    ).toMatchObject({ field: "rows", message: expect.stringMatching(/"App"/u) })
    expect(
      refusal("radar", {
        profiles: [
          ["Northwind", [null, null, null, null, null, null]],
          ["Rival", [60, 70, 50, 80, 40, 65]],
        ],
      }),
    ).toMatchObject({ field: "profiles", message: expect.stringMatching(/"Northwind"/u) })
  })

  it("are refused by field when a treemap's parts add to nothing", () => {
    const rows = ["North", "South", "East", "West"].map((name) => [name, 0])
    expect(refusal("treemap", { rows, focus: "" })).toMatchObject({ field: "rows" })
  })

  it("are refused when a funnel widens past a missing count", () => {
    const stages = [
      { name: "Visited", count: 1000 },
      { name: "Signed up", count: null, reason: "Not tracked" },
      { name: "Paid", count: 2000, reason: "Trial ended" },
    ]
    expect(refusal("funnel", { stages })).toMatchObject({
      field: "stages",
      message: expect.stringMatching(/only narrows/u),
    })
  })
})
