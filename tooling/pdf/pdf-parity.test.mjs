import assert from "node:assert/strict"
import { test } from "node:test"
import { PNG } from "pngjs"
import { difference, sliced } from "./pdf-parity.mjs"

function picture(paint) {
  const png = new PNG({ width: 20, height: 20 })
  for (let y = 0; y < 20; y += 1)
    for (let x = 0; x < 20; x += 1) {
      const [r, g, b] = paint(x, y)
      const at = (y * 20 + x) * 4
      png.data.set([r, g, b, 255], at)
    }
  return png
}

const line = (row, shade = [0, 0, 0]) => picture((_, y) => (y === row ? shade : [255, 255, 255]))

test("a line one pixel off or softened across two rows is not a difference", () => {
  assert.equal(difference(line(10), line(11)).off, 0)
  const soft = picture((_, y) => (y === 10 || y === 11 ? [128, 128, 128] : [255, 255, 255]))
  assert.equal(difference(line(10), soft).off, 0)
})

test("a missing line or a wrong colour is", () => {
  assert.equal(
    difference(
      line(10),
      picture(() => [255, 255, 255]),
    ).off,
    20,
  )
  assert.equal(difference(line(10), line(10, [255, 0, 0])).off, 20)
})

test("four runs in a row paint every block exactly once, whatever run they start at", () => {
  const names = Array.from({ length: 251 }, (_, at) => `block-${String(at)}`)
  for (const start of [0, 1, 7, 4_242]) {
    const runs = [0, 1, 2, 3].map((step) => names.filter(sliced(names, `${String(start + step)}/4`)))
    assert.deepEqual(runs.flat().sort(), [...names].sort())
    for (const run of runs) assert.ok(run.length >= 62 && run.length <= 63)
  }
  assert.equal(names.filter(sliced(names, undefined)).length, 251)
  assert.throws(() => sliced(names, "a/4"), /--slice takes <run>\/<parts>/)
})
