import assert from "node:assert/strict"
import { changedShapes, readShapes, shapesFault } from "./deck-shapes-kept.mjs"

const source = (lines) => `const shapes: Readonly<Record<number, string>> = {\n${lines}\n}\n`
const main = readShapes(source('  1: "c3234531ed8b1e3b",'))

assert.deepEqual(main, { 1: "c3234531ed8b1e3b" })
assert.deepEqual(readShapes(source('  1: "aa",\n  2: "bb",')), { 1: "aa", 2: "bb" })
assert.deepEqual(readShapes("const other = {}\n"), {})
assert.equal(readShapes(undefined), undefined)

assert.equal(shapesFault({ base: main, head: main }), undefined)
assert.equal(shapesFault({ base: main, head: { ...main, 2: "0123456789abcdef" } }), undefined)
assert.match(
  shapesFault({ base: main, head: readShapes(source('  1: "0123456789abcdef",')) }),
  /changed the stored shape of deck format 1\. .* raise deckFormat and add a new line instead\./,
)
assert.deepEqual(changedShapes({ base: main, head: {} }), ["1"])
assert.deepEqual(changedShapes({ base: { 1: "a", 2: "b" }, head: { 1: "a", 2: "c", 3: "d" } }), ["2"])
assert.deepEqual(changedShapes({ base: undefined, head: main }), [])
