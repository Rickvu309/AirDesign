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
  expect((await run(`animate({ target: "${c}", leave: 6 })`)).note).toContain("does not come in before it is to leave")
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

it("waits for the move of a list that really ends last or starts first, however long each is and whatever it waits for", async () => {
  const { result, moves } = await opened(`
    const long = animate({ target: a, at: 1, for: 4, to: { x: 5 } })
    const short = animate({ target: b, at: 2, for: 0.5, to: { x: 5 } })
    const chained = animate({ target: c, after: long, for: 1, to: { x: 5 } })
    const ends = animate({ target: title, after: [short, long], to: { x: 5 } })
    const all = animate({ target: title, after: [long, chained, short], to: { y: 5 } })
    const first = animate({ target: spot, with: [chained, short], to: { x: 5 } })
    ;({ a, b, c, title, spot })`)
  const [{ after: ends }, { after: all }] = moves(result.title) as [doom.Move, doom.Move]
  expect(ends).toEqual({ layer: result.a, move: 1 })
  expect(all).toEqual({ layer: result.c, move: 1 })
  expect(moves(result.spot)![0]!.with).toEqual({ layer: result.b, move: 1 })
})

it("leaves by the entrance itself: not by a push, a count or an older one, and with its curve turned round", async () => {
  const { result, moves, run } = await opened(`
    act({ do: "add", target: a, at: 1 })
    animate({ target: title, at: 1, from: { count: 0 } })
    animate({ target: title, at: 1, from: { y: 60 } })
    animate({ target: title, at: 1, bend: 0.4, from: { opacity: 0 } })
    animate({ target: title, leave: 4 })
    animate({ target: spot, at: 0, from: { x: -900 } })
    animate({ target: spot, leave: 2 })
    animate({ target: spot, at: 4, from: { x: 2000 } })
    animate({ target: spot, leave: 6 })
    act({ do: "type", target: title, at: 5 })
    animate({ target: title, leave: 7 })
    ;({ a, b, title, spot })`)
  const { a, b, title, spot } = result
  const left = (id: string) => moves(id)!.filter(({ to }) => to !== undefined && to.typed === undefined)
  expect(left(title).map(({ to, bend }) => [to, bend])).toEqual([
    [{ y: 60, opacity: 0 }, -0.4],
    [{ opacity: 0 }, undefined],
  ])
  expect(left(spot).map(({ to }) => to)).toEqual([{ x: -900 }, { x: 2000 }])
  expect((await run(`animate({ targets: ["${a}", "${b}"], leave: 5 })`)).note).toContain(b)
  expect((await run(`animate({ target: "${a}", leave: true })`)).note).toContain("true beside after, before or with")
})

it("has every row gone by the beat it is given, and keeps to one shot", async () => {
  const { result, moves, run } = await opened(`
    animate({ target: title, at: 1, for: 2, by: "letter", every: 0.1, from: { opacity: 0 } })
    animate({ target: a, at: 1, for: 0.5, from: { opacity: 0 } })
    const next = animate({ target: spot, at: 7, to: { x: 60 } })
    animate({ targets: [title, a], leave: true, before: next, every: 0.1 })
    const shot2 = insert({ kind: "shot", name: "Next", beats: 6, ground: "accent1" })
    const far = insert({ parent: shot2, kind: "frame", box: { x: 0, y: 0, w: 10, h: 10 } })
    ;({ a, title, far })`)
  const { a, title, far } = result
  expect(moves(title)![1]!.before).toBeDefined()
  expect(moves(a)![1]).toMatchObject({ with: { layer: title, move: 2 }, plus: 0.1 })
  const both = await run(`animate({ targets: ["${a}", "${far}"], every: 0.1, to: { x: 1 } })`)
  expect(both.note).toContain("Send one animate for each shot")
})

it("keeps the other rows where they are when one gets a new start or is taken out", async () => {
  const { result, moves, landed, run } = await opened(`
    const come = animate({ targets: [a, b, c], at: 3, every: 0.5, from: { opacity: 0 } })
    const next = animate({ target: title, at: 7, to: { x: 1 } })
    const go = animate({ targets: [a, b, c], before: next, every: 0.2, to: { opacity: 0 } })
    ;({ b, c, title, come, go })`)
  const { b, c, title, come, go } = result
  const sent = (move: unknown, more = "") => `animate({ target: ${JSON.stringify(move)}${more} })`
  await landed(sent(come[2], ", at: 5"))
  expect(moves(c)![0]).toEqual({ id: 1, at: 5, from: { opacity: 0 } })
  expect((await run(sent(come[1], ", every: 1"))).note).toContain("own plus is its delay")
  await landed(`remove({ target: ${JSON.stringify(come[0])} })`)
  expect(moves(b)![0]).toEqual({ id: 1, at: 3, plus: 0.5, from: { opacity: 0 } })
  await landed(`remove({ target: ${JSON.stringify(go[2])} })`)
  expect(moves(b)![1]).toMatchObject({ before: { layer: title, move: 1 }, plus: -0.2 })
})

it("goes back through a menu that opened, a bar that grew and a frame that is turned", async () => {
  const { result, moves } = await opened(`
    const menu = insert({ parent: shot, kind: "frame", box: { x: 900, y: 100, w: 300, h: 300 } })
    insert({ parent: menu, kind: "frame", box: { x: 10, y: 10, w: 100, h: 40 } })
    act({ do: "open", target: menu, from: spot, at: 1 })
    animate({ target: a, at: 1, pivot: [0.5, 1], from: { h: 0 } })
    const tilt = insert({ parent: shot, kind: "frame", clip: true, box: { x: 1040, y: 420, w: 700, h: 500, rotation: 20 } })
    const strip = insert({ parent: tilt, kind: "frame", box: { x: 20, y: 200, w: 660, h: 100 } })
    animate({ target: strip, at: 1, from: { x: 700 } })
    animate({ targets: [menu, a, strip], leave: 5 })
    ;({ menu, a, strip })`)
  const out = (id: string) => moves(id)!.at(-1)!
  expect(out(result.menu)).toMatchObject({ at: 5, to: { opacity: 0, scale: 0.92 } })
  expect(out(result.menu).by).toBeUndefined()
  expect(out(result.a)).toMatchObject({ pivot: [0.5, 1], to: { h: 0 } })
  expect(out(result.strip).to).toEqual({ x: 700 })
})
