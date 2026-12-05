import { expect, it } from "vitest"

import { columnFrame, gridFrame, noPadding, originBox, plotFrame, rowFrame } from "./block-tree.js"

const zero = { t: 0, r: 0, b: 0, l: 0 }

it("spells a column with no gap, no padding and top-left alignment unless asked", () => {
  expect(columnFrame("Words", { sizing: { w: "fill", h: "hug" } }, [])).toEqual({
    type: "frame",
    name: "Words",
    props: { sizing: { w: "fill", h: "hug" }, layout: { mode: "column", gap: 0, padding: zero, align: "top-left" } },
    children: [],
  })
})

it("passes a row's gap, padding, alignment and wrap through as written", () => {
  const padding = { t: 4, r: 8, b: 4, l: 8 }
  const row = rowFrame("Tags", { gap: "{space.100}", padding, align: "center-left", wrap: true }, [])
  expect(row.props).toEqual({
    layout: { mode: "row", gap: "{space.100}", padding, align: "center-left", wrap: true },
  })
  expect(rowFrame("Plain", {}, []).props?.layout).not.toHaveProperty("wrap")
})

it("places a grid and a plot like their written layouts", () => {
  expect(
    gridFrame("Cards", { columns: [{ fr: 1 }, { fr: 1 }], rows: ["hug"], cell: { row: 0, col: 1 } }, []).props,
  ).toEqual({
    cell: { row: 0, col: 1 },
    layout: { mode: "grid", columns: [{ fr: 1 }, { fr: 1 }], rows: ["hug"], gap: 0, padding: zero },
  })
  const x = { kind: "linear", min: 0, max: 1 } as const
  const y = { kind: "band", count: 1, share: 1 } as const
  expect(plotFrame("Plot", { x, y }, []).props).toEqual({ layout: { mode: "plot", x, y, padding: zero } })
})

it("sets an unrotated, unflipped box at the origin", () => {
  expect(noPadding).toEqual(zero)
  expect(originBox("{layout.region.body.w}", 0)).toEqual({
    x: 0,
    y: 0,
    w: "{layout.region.body.w}",
    h: 0,
    rotation: 0,
    flipH: false,
    flipV: false,
  })
})
