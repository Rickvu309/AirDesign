import assert from "node:assert/strict"
import { test } from "node:test"
import { cellsOf } from "./sheet.mjs"

const wide = {
  bar: {
    about: "A long bar",
    category: "test",
    box: [400, 40],
    params: {},
    draw: () => [{ name: "bar", d: "M-200 0L200 0", stroke: "ink", width: 4 }],
  },
}

test("scales stroke widths with the shape, as draw() does", () => {
  const [[cell]] = cellsOf({ from: wide })
  assert.equal(cell.strokes[0].width, 1)
})
