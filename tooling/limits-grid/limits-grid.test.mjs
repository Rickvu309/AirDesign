import assert from "node:assert/strict"
import { gridTable, parseGridArgs } from "./limits-grid.mjs"

assert.deepEqual(parseGridArgs(["--out", "x", "--load", "80", "--corners", "lines,han"]), {
  load: 80,
  corners: ["lines", "han"],
  ops: undefined,
  out: "x",
})
assert.match(parseGridArgs(["--load", "80"]).error, /--out is required/)
assert.match(parseGridArgs(["--out", "x", "--load", "-1"]).error, /whole number/)
assert.match(parseGridArgs(["--out"]).error, /needs a value/)

const row = (corner, op, longest, load, rss = 900, heap = 400) => ({ corner, op, longest, load, rss, heap })
const { table, over, said } = gridTable([
  row("lines", "open", 743, 69),
  row("lines", "present", 2_100, 80, 2_400, 1_100),
  row("han", "open", 40, 79),
])
assert.equal(
  table,
  [
    "| operation | lines | han |",
    "| --- | --- | --- |",
    "| open | 0.7 | 0.0 |",
    "| present | **2.1** |  |",
    "| most RSS, MB | 2400 | 900 |",
    "| most heap, MB | 1100 | 400 |",
  ].join("\n"),
)
assert.deepEqual(
  over.map((each) => each.op),
  ["present"],
)
assert.equal(said, "1 of 3 cells over 2.0 s, at load 69 to 80")
