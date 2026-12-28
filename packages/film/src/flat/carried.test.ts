import type { Resolved } from "@airdesign/doom"
import { expect, it } from "vitest"
import { asPlayed, cutsOf, type Film, type FilmShot, isFlat } from "../film.js"
import { buttonAndCard, flatFilm, movingGrounds } from "../testing/flat-film.js"
import { geistFace } from "../testing/laid-text.js"
import { type Carried, carriedOver } from "./carried.js"
import { around, cornersIn, sightMatrix } from "./geometry.js"
import { identityMatrix, multiplyMatrix } from "@airdesign/doom"
import { moverOf } from "./motion.js"
import { raised } from "./raised.js"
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

it("carries a layer over its own frame only: a pointer that lies above the frame stays above", () => {
  const [card] = second.layers
  const list = { ...card!, id: "list", clip: true, children: [{ ...card!, children: [] }] }
  const pointer = { ...card!, id: "pointer", children: [] }
  const motion = { list: [{ keys: [{ at: 0, lift: 9 }] }], pointer: [{ keys: [{ at: 0, lift: 9 }] }] }
  const { shot, steered } = carriedOver(first, { ...second, motion, layers: [list, pointer] }, second.same!)
  const painted = raised(moverOf(shot, steered), shot.layers, 0.5).map(({ id }) => id)
  const order = ["list", "free:card", "pointer"]
  expect(painted.filter((id) => order.includes(id))).toEqual(order)
})

it("a lifted card passes over the cards of its own frame, not over what lies above the frame", () => {
  const stack = ["list", "free:one", "before:a", "free:two", "before:b", "before:over.", "pointer"]
  const nodes = stack.map((id) => ({ ...second.layers[0]!, id, children: [] }))
  const motion = { "free:one": [{ keys: [{ at: 0, lift: 20 }] }] }
  const painted = raised(moverOf({ ...second, layers: nodes, motion }), nodes, 0.5).map(({ id }) => id)
  expect(painted).toEqual(["list", "free:two", "before:b", "free:one", "before:a", "before:over.", "pointer"])
})

it("sends each pair at its own time, and keeps it where it stood until then", () => {
  const [says] = first.layers.filter(({ id }) => id !== "send")
  const lone = { ...second.layers[0]!, id: "later", children: [] }
  const pairs = [
    { from: "send", to: "card", beats: 0.5 },
    { from: says!.id, to: "later", at: 0.8, beats: 0.6, ease: "even" as const },
  ]
  const carried = carriedOver(first, { ...second, layers: [...second.layers, lone] }, { ...second.same!, pairs })
  const stood = standsAt({ shot: first }, says!.id, first.beats)
  expect([0, 0.4, 0.8].map((beat) => standsAt(carried, "later", beat))).toEqual([stood, stood, stood])
  expect(standsAt(carried, "card", 0.5)).toEqual([580, 230, 760, 560])
  expect(standsAt(carried, "later", 1.4)).toEqual([580, 230, 760, 560])
})

it("keeps the shot before whole under a layer that grows over the full screen", () => {
  const [card] = second.layers
  const box = { ...card!.box, x: 0, y: 0, w: 1920, h: 1080 }
  const screen = { ...card!, box, radius: [0, 0, 0, 0] as const, children: [] }
  const { shot, steered } = carriedOver(first, { ...second, layers: [screen] }, second.same!)
  const mover = moverOf(shot, steered)
  expect(shot.leaving).toMatchObject({ from: 1.2, to: 1.2 })
  expect([0, 0.6, 1.19, 1.2].map((beat) => mover.now("before:rest", beat).opacity)).toEqual([1, 1, 1, 0])
})

it("stretches a drawn outline with the size of its layer", () => {
  const source = { ...second.layers[0]!, geometry: { kind: "path" as const, d: "M0 0L760 560Z" } }
  const { now } = moverOf({ ...second, motion: { card: [{ keys: [{ at: 0, w: 380, h: 280 }] }] } })
  expect(posed(source, now("card", 1), identityMatrix).node.geometry).toMatchObject({ d: "M0 0L380 280Z" })
})

it("gives a join to both of its shots, never longer than they have room for", () => {
  const joined = { ...second, join: { how: "fade" as const, beats: 9, ease: "soft" as const } }
  const { same: _, ...after } = joined
  const film: Film<FilmShot> = { ...flatFilm(typeface), shots: [first, after] }
  const [one, other] = film.shots.map((shot) => asPlayed(film, shot) as FlatShot)
  expect([one!.join, one!.next?.id, one!.next?.join?.beats]).toEqual([undefined, second.id, 3])
  expect([other!.before?.id, other!.join?.beats, other!.next]).toEqual([first.id, 3, undefined])
  const uneven: Film<FilmShot> = { ...film, fps: 30, shots: [{ ...first, beats: 2.5 }, after] }
  expect((asPlayed(uneven, after) as FlatShot).join?.lasts).toBeCloseTo(38 / 15, 5)
})

it("keeps the ground of the shot before at the beat it had reached", () => {
  expect(played().shot.leaving?.left).toBe(first.beats)
})

it("lets a ground that flows run on through a cut and a join, and leaves every other ground alone", () => {
  const film = movingGrounds()
  const startOf = (shot: FlatShot | undefined) => (shot?.ground?.kind === "moving" ? shot.ground.start : "still")
  const starts = (own: Film<FilmShot>) =>
    own.shots.map((shot) => {
      const { before, next, ...played } = asPlayed(own, shot) as FlatShot
      return [startOf(before), startOf(played), startOf(next)]
    })
  const [flows, turns, answers] = film.shots as [FlatShot, FlatShot, FlatShot]
  const pushed: FlatShot = { ...turns, join: { how: "push", beats: 1, ease: "soft" } }
  expect(starts(film)).toEqual([
    ["still", 0, "still"],
    ["still", 3, "still"],
    ["still", undefined, "still"],
  ])
  expect(starts({ ...film, shots: [flows, pushed, answers] }).slice(0, 2)).toEqual([
    ["still", 0, 3],
    [0, 3, "still"],
  ])
  expect(starts({ ...film, shots: [answers, turns, flows] }).map(([, own]) => own)).toEqual([undefined, 0, 3])
})
