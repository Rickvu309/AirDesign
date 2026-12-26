import type { Resolved } from "@airdesign/doom"
import { expect, it } from "vitest"
import { asPlayed, cutsOf, type Film, type FilmShot, isFlat } from "../film.js"
import { buttonAndCard, flatFilm } from "../testing/flat-film.js"
import { geistFace } from "../testing/laid-text.js"
import { carriedOver } from "./carried.js"
import { around, cornersIn, sightMatrix } from "./geometry.js"
import { identityMatrix, multiplyMatrix } from "@airdesign/doom"
import { moverOf, sightAt } from "./motion.js"
import { posed } from "./posed.js"
import type { FlatShot } from "./shot.js"

const typeface = await geistFace()
const [first, second] = buttonAndCard(typeface)
const played = () => carriedOver(first, second, second.same!)

function standsAt(shot: FlatShot, id: string, beat: number) {
  const view = sightMatrix(sightAt(shot.camera, shot.size, beat), 1920, 1080)
  const node = shot.layers.find((each) => each.id === id)!
  const { node: now, matrix } = posed(node, moverOf(shot).now(id, beat), identityMatrix)
  const { x, y, w, h } = around(cornersIn(multiplyMatrix(view, matrix), { x: 0, y: 0, w: now.box.w, h: now.box.h }))
  return [x, y, w, h].map(Math.round)
}

const every = (nodes: readonly Resolved[]): Resolved[] => nodes.flatMap((node) => [node, ...every(node.children)])

it("starts the card exactly where the button stood, seen through both cameras", () => {
  expect(standsAt(played(), "card", 0)).toEqual(standsAt(first, "send", first.beats))
})

it("ends on the card as it was designed, with nothing left of the shot before", () => {
  const shot = played()
  expect(standsAt(shot, "card", 1.2)).toEqual([580, 230, 760, 560])
  const mover = moverOf(shot)
  const left = every(shot.layers).filter(({ id }) => id.startsWith("before:"))
  const roots = left.filter(({ id }) => ["before:rest", "before:send"].includes(id))
  expect(roots).toHaveLength(2)
  for (const { id } of roots) expect(mover.now(id, 1.2).opacity, id).toBe(0)
})

it("carries nothing when the shot before is hidden, or is no flat shot", () => {
  const film = flatFilm(typeface)
  const hidden: Film<FilmShot> = { ...film, shots: [{ ...first, skipped: true }, second] }
  expect(asPlayed(hidden, second)).toBe(second)
  const shown = cutsOf(film).map(({ shot }) => (isFlat(shot) ? shot.before?.id : null))
  expect(shown).toEqual([undefined, "press"])
})
