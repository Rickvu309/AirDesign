import { expect, it } from "vitest"

import { doomFromTree } from "../history/index.js"
import { cornersOf, measureWith, placeSlide, resolveSlide } from "../layout/index.js"
import {
  type Doom,
  type Matrix,
  type Resolved,
  boxMatrix,
  contentMatrix,
  foldToJson,
  identity,
  limits,
  readFold,
  textFromMarkdown,
} from "../model/index.js"
import { plainTheme } from "../testing/doom-fixtures-art.js"

const depth = 3_000
const measure = measureWith({})

function deep(): { readonly doom: Doom; readonly slide: string } {
  const box = { x: 3, y: 2, w: 1800, h: 1000, rotation: 0, flipH: false, flipV: false }
  const grown = doomFromTree({
    theme: plainTheme,
    slides: [
      { children: [{ type: "shape", name: "leaf", props: { box, text: textFromMarkdown("Revenue", "body") } }] },
    ],
  })
  const json = foldToJson(grown.doom) as { nodes: Record<string, Record<string, unknown>> }
  let holder: string = grown.slides[0]!
  for (let at = 0; at < depth; at += 1) {
    const id = `d:${String(at)}`
    json.nodes[id] = { id, rev: 1, type: "frame", parent: { id: holder, at: "a0" }, box: { ...box, rotation: at % 7 } }
    holder = id
  }
  json.nodes[grown.ids.leaf!]!.parent = { id: holder, at: "a0" }
  return { doom: readFold(json)!, slide: grown.slides[0]! }
}

function painted(layers: readonly Resolved[]) {
  const found = new Map<string, { readonly matrix: Matrix; readonly depth: number }>()
  const waiting = layers.map((layer) => ({ layer, within: identity, depth: 1 }))
  for (let step = waiting.pop(); step !== undefined; step = waiting.pop()) {
    const matrix = boxMatrix(step.within, step.layer.box)
    found.set(step.layer.id, { matrix, depth: step.depth })
    for (const child of step.layer.children)
      waiting.push({ layer: child, within: contentMatrix(matrix, step.layer.box), depth: step.depth + 1 })
  }
  return found
}

it(`paints every layer of a deck an older build nested ${String(depth)} frames deep where it sits, at most ${String(limits.depth + 1)} levels down`, () => {
  const { doom, slide } = deep()
  const shown = painted(resolveSlide(doom, slide as never, measure))
  const placed = placeSlide(doom, slide as never, measure)
  expect(shown.size).toBe(depth + 1)
  expect(Math.max(...[...shown.values()].map((each) => each.depth))).toBe(limits.depth + 1)
  for (const [id, { matrix }] of shown) {
    const want = placed.get(id as never)!
    const got = cornersOf(matrix, want.box)
    for (const [at, corner] of got.entries()) {
      expect(corner.x).toBeCloseTo(want.corners[at]!.x, 6)
      expect(corner.y).toBeCloseTo(want.corners[at]!.y, 6)
    }
  }
})
