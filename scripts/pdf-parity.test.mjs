import assert from "node:assert/strict"
import { test } from "node:test"
import { PNG } from "pngjs"
import { difference, withoutUnpainted } from "./pdf-parity.mjs"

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

test("the check leaves out text, pictures and icons, which the writer does not paint yet", () => {
  const stripped = withoutUnpainted({
    text: { lines: [] },
    fills: [{ kind: "image" }, { kind: "solid" }],
    children: [
      { geometry: { kind: "icon" }, fills: [], children: [] },
      { geometry: null, text: {}, fills: [], children: [] },
    ],
  })
  assert.equal(stripped.text, null)
  assert.deepEqual(stripped.fills, [{ kind: "solid" }])
  assert.deepEqual(stripped.children, [{ geometry: null, text: null, fills: [], children: [] }])
})
