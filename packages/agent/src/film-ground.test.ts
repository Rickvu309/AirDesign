import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { brandInk, coral, teal } from "./testing/brand-art.js"
import { openFilm } from "./testing/open-film.js"

const shot = `const shot = insert({ kind: "shot", name: "Ask", beats: 8 })
  const card = insert({ parent: shot, kind: "frame", box: { x: 400, y: 300, w: 800, h: 400 } })
  const send = insert({ parent: card, kind: "shape", shape: "rect", box: { x: 600, y: 300, w: 100, h: 40 } })
`

it("gives a shot a ground that moves, turns it with a press, shifts it, and takes it back", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}
    const press = animate({ target: send, at: 2, for: 0.5, to: { scale: 0.9 }, press: true })
    update({ target: shot, ground: {
      look: "dots",
      colors: ["${coral}", "${teal}", "accent1"],
      turns: [{ after: press, layer: send, colors: ["accent1", "${coral}"] }, { at: 5, colors: ["${brandInk.text}", "${coral}"] }],
    } })
    shift({ shot, from: 4, by: 1 })
    ;({ shot, send, read: get({ target: shot }).ground })`)
  const ground = {
    look: "dots",
    colors: [coral, teal, { var: "accent1" }],
    turns: [
      { after: { layer: result.send, move: 1 }, layer: result.send, colors: [{ var: "accent1" }, coral] },
      { at: 6, colors: [brandInk.text, coral] },
    ],
  }
  expect(result.read).toEqual(ground)
  const node = () => fold().nodes.get(result.shot)
  expect(doom.propOf(node(), "timing")?.ground).toEqual(ground)
  expect(doom.propOf(node(), "fills")).toMatchObject([{ kind: "solid", color: coral }])
  const { problems } = (await landed(`remove({ target: "${result.send}" }); get({ target: "${result.shot}" })`)).result
  expect(JSON.stringify(problems)).toContain("The ground turns out of a layer that is gone")
  await landed(`update({ target: "${result.shot}", ground: "accent1" })`)
  expect(doom.propOf(node(), "timing")).not.toHaveProperty("ground")
})

it("starts a ground on a color of the film, takes back what it read, and keeps its turns by their move", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}
    const press = animate({ target: send, at: 2, for: 0.5, to: { scale: 0.9 }, press: true })
    update({ target: shot, ground: { look: "flow", colors: ["accent1-20", "accent2"], turns: [
      { after: press, colors: ["accent2"] },
      { at: 3, plus: 2, colors: ["accent1"] },
      { at: 5, plus: -3, colors: ["accent2"] },
    ] } })
    shift({ shot, from: 4, by: 1 })
    const read = get({ target: shot }).ground
    update({ target: shot, ground: read })
    remove({ target: press })
    ;({ shot, read, again: get({ target: shot }), move: animate({ target: send, at: 6, to: { x: 9 } }) })`)
  const { shot: id, read, again, move } = result
  expect(again.ground).toEqual(read)
  expect(read.turns.slice(1)).toMatchObject([{ at: 6 }, { at: 5, plus: -3 }])
  expect(read.turns[1]).not.toHaveProperty("plus")
  expect(doom.propOf(fold().nodes.get(id), "fills")).toEqual([{ kind: "solid", color: { var: "accent1", tint: -0.2 } }])
  expect(JSON.stringify(again.problems)).toContain("A turn of the ground waits for a move that this shot does not show")
  expect(move.move).toBe(2)
})

it("refuses a ground it can't read, in the words that were sent", async () => {
  const { landed, run } = await openFilm()
  const { result } = await landed(`${shot}const next = insert({ kind: "shot", beats: 6 })
    ;({ shot, plan: insert({ parent: next, kind: "shape", shape: "rect", box: { x: 0, y: 0, w: 9, h: 9 } }) })`)
  const names = `const { shot, plan } = ${JSON.stringify(result)}
    const flow = { look: "flow", colors: ["accent1"] }\n`
  for (const [script, says] of [
    [`update({ target: shot, ground: { colors: ["accent1"] } })`, "field ground.look. Give plain, flow, dots."],
    [`update({ target: shot, ground: { look: "waves", colors: ["accent1"] } })`, "field ground.look. Give plain"],
    [`update({ target: shot, ground: { look: "dots", colors: ["accent1"] } })`, "field ground.colors."],
    [`update({ target: shot, ground: { look: "flow", colors: ["beige"] } })`, "field ground.colors. Give 1 to 5"],
    [`update({ target: shot, ground: { ...flow, turns: [{ colors: ["accent1"] }] } })`, "field ground.turns.0.at."],
    [
      `update({ target: shot, ground: { ...flow, turns: [{ at: 1, colors: ["accent1"], layer: plan }] } })`,
      "field ground.turns.0.layer. Give a layer of the same shot.",
    ],
    [
      `update({ target: shot, ground: { ...flow, turns: [{ at: 1, colors: ["accent1"], feel: "no" }] } })`,
      "field ground.turns.0.feel.",
    ],
  ] as const) {
    const { ok, note } = await run(`${names}${script}`)
    expect(ok, script).toBe(false)
    expect(String(note)).toContain(says)
  }
})
