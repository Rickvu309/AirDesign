import assert from "node:assert/strict"
import { changedShapes, readFormats, readShapes, shapesFault, stampFault } from "./deck-shapes-kept.mjs"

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

const formats = (reads, stamped) =>
  readFormats(
    `export const deckFormat = ${reads}\n${stamped === undefined ? "" : `\nexport const stampedFormat = ${stamped}\n`}`,
  )

assert.deepEqual(formats(1), { reads: 1, stamped: 1 })
assert.deepEqual(formats(2, 1), { reads: 2, stamped: 1 })
assert.equal(readFormats(undefined), undefined)
assert.equal(stampFault({ base: formats(1), head: formats(2, 1) }), undefined)
assert.equal(stampFault({ base: formats(2, 1), head: formats(2, 2) }), undefined)
assert.equal(stampFault({ base: formats(2, 2), head: formats(3, 2) }), undefined)
assert.match(
  stampFault({ base: formats(1), head: formats(2) }),
  /stamps deck format 2, but main's code reads only up to 1\. .* raise stampedFormat in its own change/,
)
assert.match(stampFault({ base: formats(2, 2), head: formats(3, 3) }), /stamps deck format 3/)
