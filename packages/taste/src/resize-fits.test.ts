import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, fitMeasure, formats, placementRules, refitBlocks, startRules, styles, variablesOf } from "./index.js"

const [theme, size] = [styles.find(({ id }) => id === "house")!.theme, formats[0]!.size]
const person: doom.Author = { kind: "person", id: "quan" }
let edits = 0
let minted = 0
const mint = () => doom.nodeId(`f:${String((minted += 1))}`)

function placed(name: string) {
  const empty = doom.doomFromTree({ theme, size, slides: [{ children: [] }] }).doom
  const slide = doom.slidesOf(empty)[0]!.id
  const piece = block(name, {}, { theme, size, room: {} })
  const made = doom.intentWrites(empty, [{ op: "paste", parent: slide, piece, box: { x: 120, y: 160 } }], {
    mint,
    placement: placementRules,
    starts: startRules,
  })
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  const fold = dragged(empty, made.writes)
  if (doom.isRefusal(fold)) throw new Error(JSON.stringify(fold))
  return { fold: fold.after, slide, root: doom.childrenOf(fold.after, slide)[0]!.id }
}

function dragged(fold: doom.Doom, writes: readonly doom.Write[]) {
  return doom.land(fold, writes, {
    author: person,
    once: `fit-${String((edits += 1))}`,
    measure: fitMeasure,
    starts: startRules,
    variables: variablesOf,
    refit: refitBlocks,
  })
}

function painted(fold: doom.Doom, slide: doom.NodeId) {
  const [root] = doom.resolveSlide(fold, slide, fitMeasure)
  let past = 0
  const walk = (node: doom.Resolved, x: number, y: number) => {
    for (const kid of node.children) {
      const [left, top] = [x + kid.box.x, y + kid.box.y]
      if (kid.type === "shape" || kid.fills.length > 0 || kid.strokes.length > 0)
        past = Math.max(past, -left, -top, left + kid.box.w - root!.box.w, top + kid.box.h - root!.box.h)
      walk(kid, left, top)
    }
  }
  walk(root!, 0, 0)
  return { w: Math.round(root!.box.w), h: Math.round(root!.box.h), past: Math.round(past) }
}

const boxOf = (fold: doom.Doom, root: doom.NodeId) => doom.propOf(fold.nodes.get(root), "box")!

describe("a person's resize redraws a block that draws to its width", () => {
  for (const name of ["rag-pipeline", "rack"])
    it(`${name}, made narrower by an edge drag`, () => {
      const { fold, slide, root } = placed(name)
      const box = boxOf(fold, root)
      const landing = dragged(fold, [{ node: root, prop: "box", value: { ...box, w: 1248 } }])
      if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
      expect(painted(landing.after, slide)).toMatchObject({ w: 1248, past: 0 })
      expect(doom.propOf(landing.after.nodes.get(root), "origin")).toBeDefined()
    })
})

describe("a person's resize stops where the block's content still fits", () => {
  it("keeps the asked width and takes the height the words need", () => {
    const { fold, slide, root } = placed("bump-chart")
    const box = boxOf(fold, root)
    const asked = { w: Math.round(box.w * 0.6), h: Math.round(box.h * 0.6) }
    const landing = dragged(fold, [{ node: root, prop: "box", value: { ...box, ...asked } }])
    if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
    const drawn = painted(landing.after, slide)
    expect(drawn.past).toBeLessThanOrEqual(1)
    expect(drawn.w).toBeGreaterThanOrEqual(asked.w)
    expect(drawn.h).toBeGreaterThan(asked.h)
    expect(drawn.h).toBeLessThan(box.h)
    expect(doom.propOf(landing.after.nodes.get(root), "origin")).toBeDefined()
  })

  it("refuses a resize that cannot shrink the block at all, naming its box", () => {
    const { fold, root } = placed("bump-chart")
    const box = boxOf(fold, root)
    const least = dragged(fold, [{ node: root, prop: "box", value: { ...box, h: 100 } }])
    if (doom.isRefusal(least)) throw new Error(JSON.stringify(least))
    const held = boxOf(least.after, root)
    const again = dragged(least.after, [{ node: root, prop: "box", value: { ...held, h: held.h - 20 } }])
    expect(again).toMatchObject({ refused: "shape", node: root, field: "box", expect: { code: "content-room" } })
  })

  it("lets a block whose content sets its height grow no taller than the slide's body", () => {
    const { fold, slide, root } = placed("decision-tree")
    const box = boxOf(fold, root)
    const landing = dragged(fold, [{ node: root, prop: "box", value: { ...box, w: Math.round(box.w * 0.6) } }])
    if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
    const body = Number(variablesOf(theme, size)["layout.region.body.h"])
    expect(painted(landing.after, slide).h).toBeLessThanOrEqual(body)
  })
})

it("undoes a resize the content stopped, after twenty other edits, back to the block exactly", () => {
  const { fold, slide, root } = placed("bump-chart")
  const subtree = (at: doom.Doom) =>
    [root, ...doom.descendantsOf(at, root).map(({ id }) => id)].map((id) => {
      const { rev: _rev, ...kept } = at.nodes.get(id) as doom.Node & { readonly rev: unknown }
      return kept
    })
  const was = subtree(fold)
  const box = boxOf(fold, root)
  const resize = dragged(fold, [{ node: root, prop: "box", value: { ...box, w: box.w - 400, h: box.h - 300 } }])
  if (doom.isRefusal(resize)) throw new Error(JSON.stringify(resize))
  const other = doom.childrenOf(resize.after, slide).length
  let now = resize.after
  for (let at = 0; at < 20; at += 1) {
    const moved = dragged(now, [{ node: slide, prop: "name", value: `Slide ${String(at + other)}` }])
    if (doom.isRefusal(moved)) throw new Error(JSON.stringify(moved))
    now = moved.after
  }
  const back = doom.undo(
    now,
    { before: fold, step: { ...resize.edit, rev: resize.after.rev } },
    {
      author: person,
      once: "undo-late",
      measure: fitMeasure,
      owned: new Set([resize.after.rev]),
      variables: variablesOf,
    },
  )
  if (doom.isRefusal(back)) throw new Error(JSON.stringify(back))
  expect(subtree(back.after)).toEqual(was)
})
