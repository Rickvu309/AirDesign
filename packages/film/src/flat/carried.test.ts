import type { Resolved } from "@airdesign/doom"
import { expect, it } from "vitest"
import { asPlayed, cutsOf, type Film, type FilmShot, isFlat } from "../film.js"
import { buttonAndCard, flatFilm } from "../testing/flat-film.js"
import { geistFace } from "../testing/laid-text.js"
import { type Carried, carriedOver } from "./carried.js"
import { around, cornersIn, sightMatrix } from "./geometry.js"
import { identityMatrix, multiplyMatrix } from "@airdesign/doom"
import { moverOf } from "./motion.js"
import { sighterOf } from "./sight.js"
import { posed } from "./posed.js"
import type { FlatShot } from "./shot.js"

const typeface = await geistFace()
const [first, second] = buttonAndCard(typeface)
const played = () => carriedOver(first, second, second.same!)

type Played = Pick<Partial<Carried>, "steered"> & { readonly shot: FlatShot }

function standsAt({ shot, steered }: Played, id: string, beat: number) {
  const view = sightMatrix(sighterOf(shot, moverOf(shot))(null, beat), 1920, 1080)
  const node = shot.layers.find((each) => each.id === id)!
  const { node: now, matrix } = posed(node, moverOf(shot, steered).now(id, beat), identityMatrix)
  const { x, y, w, h } = around(cornersIn(multiplyMatrix(view, matrix), { x: 0, y: 0, w: now.box.w, h: now.box.h }))
  return [x, y, w, h].map(Math.round)
}

const every = (nodes: readonly Resolved[]): Resolved[] => nodes.flatMap((node) => [node, ...every(node.children)])

it("starts the card exactly where the button stood, seen through both cameras", () => {
  expect(standsAt(played(), "card", 0)).toEqual(standsAt({ shot: first }, "send", first.beats))
})

it("ends on the card as it was designed, with nothing left of the shot before", () => {
  const shot = played()
  expect(standsAt(shot, "card", 1.2)).toEqual([580, 230, 760, 560])
  const mover = moverOf(shot.shot, shot.steered)
  const left = every(shot.shot.layers).filter(({ id }) => id.startsWith("before:"))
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

it("leaves the later growth of a carried layer to the shot's own motion", () => {
  const motion = {
    card: [
      {
        keys: [
          { at: 2, w: 760 },
          { at: 2.5, w: 900, ease: "even" as const },
        ],
      },
    ],
  }
  const shot = carriedOver(first, { ...second, motion }, second.same!)
  expect(standsAt(shot, "card", 0)).toEqual(standsAt({ shot: first }, "send", first.beats))
  expect(standsAt(shot, "card", 3)[2]).toBe(900)
})

it("gives the turns of a carried layer's children to its own children only", () => {
  const motion = {
    card: [
      {
        by: "child" as const,
        each: 0.5,
        keys: [
          { at: 0, y: 40 },
          { at: 0.1, y: 0 },
        ],
      },
    ],
  }
  const { shot, steered } = carriedOver(first, { ...second, motion }, second.same!)
  const mover = moverOf(shot, steered)
  expect(mover.now("named", 0.2).y).toBe(0)
  expect(mover.now("before:says", 0.2).y).toBe(0)
})

it("lands on the shot's own movement, whatever point it turns or grows around", () => {
  const motion = {
    card: [
      {
        pivot: [0, 0] as const,
        keys: [
          { at: 0, scale: 0 },
          { at: 3, scale: 1.4, rotate: 30 },
        ],
      },
    ],
  }
  const shot = { ...second, motion }
  const carried = carriedOver(first, shot, second.same!)
  expect(standsAt(carried, "card", 0)).toEqual(standsAt({ shot: first }, "send", first.beats))
  expect(standsAt(carried, "card", 1.1999)).toEqual(standsAt({ shot }, "card", 1.1999))
})

it("carries a layer above the frame that would cut it off, and sets it down inside", () => {
  const [card] = second.layers
  const frame = { ...card!, id: "list", clip: true, children: [{ ...card!, children: [] }] }
  const { shot, steered } = carriedOver(first, { ...second, layers: [frame] }, second.same!)
  const mover = moverOf(shot, steered)
  const seen = (beat: number) => ["free:card", "card"].map((id) => mover.now(id, beat).opacity)
  expect(shot.layers.at(-1)!.id).not.toBe("list")
  expect(standsAt({ shot, steered }, "free:card", 0)).toEqual(standsAt({ shot: first }, "send", first.beats))
  expect([seen(0), seen(1.2)]).toEqual([
    [1, 0],
    [0, 1],
  ])
})
