import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { openFilm } from "./testing/open-film.js"

const scene = (pointer: string) => `const shot = insert({ kind: "shot", name: "Drag", beats: 8, ground: "background" })
  const tree = insert({ parent: shot, kind: "shape", shape: "ellipse", name: "Tree", box: { x: 340, y: 270, w: 290, h: 290 } })
  const hours = insert({ parent: shot, kind: "text", name: "Hours", text: "8 hours", box: { x: 340, y: 700, w: 500, h: 120 } })
  const top = insert({ parent: shot, kind: "shape", shape: "rect", name: "${pointer}", box: { x: 500, y: 420, w: 90, h: 104 } })
`

const highest = (view: doom.Doom, id: doom.NodeId) =>
  Math.max(
    0,
    ...(doom.propOf(view.nodes.get(id), "motion")?.moves ?? []).flatMap(({ from, to }) => [
      from?.lift ?? 0,
      to?.lift ?? 0,
    ]),
  )

it("keeps a pointer above the layer that rises under it, and says so", async () => {
  const { landed, fold } = await openFilm()
  const { result, note } = await landed(`${scene("Pointer B")}
    animate({ targets: [tree, top], at: 0.5, for: 4, to: { x: 1080 } })
    animate({ target: tree, at: 4.5, for: 0.6, from: { scale: 1.08, lift: 24 } })
    ;({ tree, top })`)
  expect(highest(fold(), result.top)).toBeGreaterThan(highest(fold(), result.tree))
  expect(note).toContain("Pointer B")
  await landed(`animate({ target: { layer: "${result.tree}", move: 2 }, from: { lift: 40 } })`)
  expect(highest(fold(), result.top)).toBe(41)
})

it("raises a pointer that presses with the card it presses, and keeps its other moves", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${scene("Arrow")}
    animate({ target: top, at: 1, to: { on: tree, lift: 0.03 } })
    animate({ target: tree, at: 2, to: { lift: 12 } })
    ;({ tree, top })`)
  expect(doom.propOf(fold().nodes.get(result.top), "motion")?.moves).toEqual([
    { id: 1, at: 1, to: { on: result.tree, lift: 13 } },
  ])
})

it("leaves a layer that is no pointer under the one that rises, whatever its name holds", async () => {
  for (const name of ["Badge", "Hand-made label", "Second hand", "Cursor AI card"]) {
    const { landed, fold } = await openFilm()
    const { result } = await landed(`${scene(name)}
      animate({ target: tree, at: 2, to: { lift: 12 } })
      ;({ tree, top })`)
    expect(doom.propOf(fold().nodes.get(result.top), "motion"), name).toBeUndefined()
  }
})

it("lets a pointer set down where its own move says so, and never lifts past the most", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${scene("Pointer")}
    animate({ target: top, at: 2, to: { x: 40, lift: 30 } })
    animate({ target: top, at: 4, to: { x: 90, lift: 0 } })
    animate({ target: tree, at: 1, to: { lift: 1000 } })
    ;({ top })`)
  expect(doom.propOf(fold().nodes.get(result.top), "motion")?.moves.map(({ to }) => to?.lift)).toEqual([1000, 0])
})
