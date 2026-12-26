import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { openFilm } from "./testing/open-film.js"

const list = `const shot = insert({ kind: "shot", name: "List", beats: 8, ground: "accent1" })
  const [a, b, c] = [0, 1, 2].map((at) =>
    insert({ parent: shot, kind: "frame", name: "Row", box: { x: 100, y: 100 + at * 200, w: 600, h: 100 } }))
  const title = insert({ parent: shot, kind: "text", text: "Three rows", box: { x: 900, y: 500, w: 600, h: 100 } })
  const spot = insert({ parent: shot, kind: "frame", name: "Spot", box: { x: 100, y: 300, w: 100, h: 100 } })
`

async function opened(script: string) {
  const { landed, fold, run } = await openFilm()
  const { result } = await landed(`${list}${script}`)
  const moves = (id: string) => doom.propOf(fold().nodes.get(id as doom.NodeId), "motion")?.moves
  return { result, moves, landed, run }
}

it("sends rows one after another, tied to the first, so a change of its start takes all along", async () => {
  const { result, moves } = await opened(`
    const come = animate({ targets: [a, b, c], at: 1, every: 0.1, from: { y: 40, opacity: 0 } })
    const reads = animate({ target: title, after: come, to: { opacity: 0.5 } })
    const goes = animate({ targets: [a, b, c], before: title, every: 0.1, to: { x: 5 } })
    const lifts = animate({ targets: [a, b, c], at: 6, every: 0.2, near: spot, to: { lift: 9 } })
    ;({ a, b, c, title, come })`)
  const { a, b, c, title, come } = result
  const from = { y: 40, opacity: 0 }
  expect(come).toEqual([a, b, c].map((layer) => ({ layer, move: 1 })))
  const tied = { layer: a, move: 1 }
  expect([a, b, c].map((id) => moves(id)![0])).toEqual([
    { id: 1, at: 1, from },
    { id: 1, with: tied, plus: 0.1, from },
    { id: 1, with: tied, plus: 0.2, from },
  ])
  expect(moves(title)![0]!.after).toEqual({ layer: c, move: 1 })
  expect(moves(c)![1]).toMatchObject({ before: { layer: title, move: 1 } })
  expect(moves(a)![1]).toMatchObject({ with: { layer: c, move: 2 }, plus: -0.2 })
  expect([a, b, c].map((id) => moves(id)![2]!.plus)).toEqual([0.2, undefined, 0.2])
})

it("sends layers out the way they came, and says so when one never came", async () => {
  const { result, moves, run } = await opened(`
    animate({ targets: [a, b], at: 1, for: 1, feel: "bouncy", every: 0.1, from: { x: -900, opacity: 0 } })
    animate({ target: title, at: 1, by: "word", every: 0.2, from: { y: 60, mask: true } })
    animate({ target: spot, show: 2 })
    animate({ targets: [a, b], leave: 6, every: 0.05 })
    animate({ targets: [title, spot], leave: true, after: a, plus: 0.5 })
    ;({ a, b, c, title, spot })`)
  const { a, b, c, title, spot } = result
  const out = { for: 0.7, feel: "guided", to: { x: -900, opacity: 0 } }
  expect(moves(a)![1]).toEqual({ id: 2, at: 6, ...out })
  expect(moves(b)![1]).toEqual({ id: 2, with: { layer: a, move: 2 }, plus: 0.05, ...out })
  const after = { layer: a, move: 2 }
  expect(moves(title)![1]).toEqual({
    ...{ id: 2, after, plus: 0.5, for: 0.7, feel: "guided" },
    ...{ by: "word", every: 0.2, to: { y: 60, mask: true } },
  })
  expect(moves(spot)![1]).toEqual({ id: 2, after, plus: 0.5, for: 0, feel: "cut", to: { opacity: 0 } })
  expect((await run(`animate({ target: "${c}", leave: 6 })`)).note).toContain("has no entrance to go back through")
  expect((await run(`animate({ target: "${a}", leave: 6, to: { x: 1 } })`)).note).toContain("takes no to")
})

it("refuses a gap or an order it does not know, and takes a weight by its name", async () => {
  const { result, moves, landed, run } = await opened(`;({ a, b, title })`)
  const { a, b, title } = result
  const asked = (more: string) => run(`animate({ targets: ["${a}", "${b}"], ${more}, to: { x: 1 } })`)
  expect((await asked(`every: "0.1"`)).note).toContain("beats between one layer and the next")
  expect((await asked(`every: 0.1, order: "random"`)).note).toContain("first, last, middle, edges, mixed")
  await landed(`animate({ target: "${title}", to: { weight: "Semi Bold" } })`)
  expect(moves(title)![0]!.to).toEqual({ weight: 600 })
})
