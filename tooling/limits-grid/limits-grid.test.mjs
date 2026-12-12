import assert from "node:assert/strict"
import { gridTable, parseGridArgs } from "./limits-grid.mjs"

assert.deepEqual(parseGridArgs(["--out", "x", "--load", "80", "--corners", "lines,han"]), {
  load: 80,
  corners: ["lines", "han"],
  ops: undefined,
  out: "x",
  crowd: undefined,
})
assert.equal(parseGridArgs(["--out", "x", "--crowd", "5"]).crowd, 5)
assert.match(parseGridArgs(["--load", "80"]).error, /--out is required/)
assert.match(parseGridArgs(["--out", "x", "--load", "-1"]).error, /whole number/)
assert.match(parseGridArgs(["--out"]).error, /needs a value/)

const row = (corner, op, longest, load, rss = 900, heap = 400, outcome = "ok") => ({
  corner,
  op,
  longest,
  load,
  rss,
  heap,
  outcome,
})
const { table, over, said, answered } = gridTable([
  row("lines", "open", 743, 69),
  row("lines", "present", 2_100, 80, 2_400, 1_100),
  row("han", "open", 40, 79),
  row("lines", "move-hub", 10, 70, 900, 400, "refused missing"),
  row("han", "move-hub", 10, 70, 900, 400, "refused missing"),
])
assert.equal(
  table,
  [
    "| operation | lines | han |",
    "| --- | --- | --- |",
    "| open | 0.7 | 0.0 |",
    "| present | **2.1** |  |",
    "| move-hub | 0.0 | 0.0 |",
    "| most RSS, MB | 2400 | 900 |",
    "| most heap, MB | 1100 | 400 |",
  ].join("\n"),
)
assert.deepEqual(
  over.map((each) => each.op),
  ["present"],
)
assert.equal(said, "1 of 5 cells over 2.0 s, at load 69 to 80")
assert.equal(answered, "move-hub: refused missing in lines, han")
