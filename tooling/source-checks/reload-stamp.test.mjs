import assert from "node:assert/strict"
import { readStamp, stampFault, themesFolder } from "./reload-stamp.mjs"

const stamp = (number, safe = "") => readStamp(JSON.stringify({ stamp: number, oldTabsSafe: safe }))
const house = `${themesFolder}house.json`

assert.deepEqual(stamp(1, "why"), { stamp: 1, safe: "why" })
assert.equal(readStamp(undefined), undefined)
assert.equal(readStamp("{"), undefined)

assert.equal(stampFault({ changed: ["apps/web/src/main.tsx"], base: stamp(1), head: stamp(1) }), undefined)
assert.match(
  stampFault({ changed: [house], base: stamp(1, "first"), head: stamp(1, "first") }),
  /house\.json changed the themes\. .* move "stamp" in packages\/catalog\/src\/reload-stamp\.json .* or say on its "oldTabsSafe" line why old tabs are safe\./,
)
assert.equal(stampFault({ changed: [house], base: stamp(1, "first"), head: stamp(2, "first") }), undefined)
assert.equal(
  stampFault({ changed: [house], base: stamp(1, "first"), head: stamp(1, "Only a colour name changed.") }),
  undefined,
)
assert.match(stampFault({ changed: [house], base: stamp(1, "first"), head: stamp(1, " ") }), /oldTabsSafe/)
assert.match(stampFault({ changed: [], base: stamp(2), head: stamp(1) }), /never goes down/)
assert.equal(stampFault({ changed: [house], base: undefined, head: stamp(1) }), undefined)
