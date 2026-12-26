import type { Hex, Motion, Move, Resolved } from "@airdesign/doom"
import { expect, it } from "vitest"
import type { Cue } from "../shot.js"
import { type Directed, planOf } from "./plan.js"

const layer = (id: string, x: number, y: number, w: number, h: number, more: Partial<Resolved> = {}): Resolved => ({
  id,
  type: "frame",
  box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
  opacity: 1,
  fills: [],
  strokes: [],
  stroke: null,
  radius: [0, 0, 0, 0],
  effects: [],
  geometry: null,
  text: null,
  clip: false,
  mask: false,
  children: [],
  ...more,
})

function words(text: string, high: number): Partial<Resolved> {
  const [size, step] = [high * 0.8, high * 0.5]
  const glyphs = [...text].map((_, at) => ({ id: at + 1, x: at * step, dx: 0, dy: 0, advance: step, cluster: at }))
  const run = { text, size, color: "text", glyphs }
  const line = { x: 0, y: 0, w: text.length * step, h: high, baseline: size, start: 0, align: "left", runs: [run] }
  return { text: { lines: [line] } as unknown as NonNullable<Resolved["text"]> }
}

const button = layer("n:1", 100, 800, 200, 60)
const rows = [0, 1, 2].map((at) => layer(`r:${String(at)}`, 0, at * 100, 700, 80))
const card = layer("n:2", 600, 200, 800, 500, { children: rows })
const pointer = layer("n:3", 1000, 900, 24, 24)
const name = layer("n:4", 500, 400, 900, 200, words("Umber", 200))
const ask = layer("n:5", 200, 200, 900, 40, words("make it sunny", 40))
const price = layer("n:6", 200, 300, 200, 40, words("1,240", 40))

type Said = Record<string, readonly Omit<Move, "id">[]>
const shotOf = (moves: Said, more: Partial<Directed> = {}): Directed => ({
  id: "s:1",
  size: { w: 1920, h: 1080 },
  ground: null,
  layers: [button, card, name, ask, price, pointer],
  timing: { beats: 8 },
  motion: Object.fromEntries(
    Object.entries(moves).map(([id, own]): [string, Motion] => [
      id,
      { moves: own.map((move, at) => ({ id: at + 1, ...move })) },
    ]),
  ),
  names: {},
  color: (color) => color as Hex,
  ...more,
})
const on = (id: string) => id as never
const heard = (moves: Said, more: Partial<Directed> = {}, ...rest: [before?: Directed, closing?: boolean]) =>
  planOf(shotOf(moves, more), ...rest).shot.sounds!
const said = (cues: readonly Cue[]) => cues.map(({ sound }) => sound)

it("gives each letter its key, and rests where the typing rests", () => {
  const [typing, ...more] = heard({ "n:5": [{ at: 1, for: 4, feel: "even", from: { typed: 0 } }] })
  expect(more).toEqual([])
  expect(typing).toMatchObject({ sound: "keys", layer: "n:5", move: 1 })
  expect(typing!.each).toHaveLength("make it sunny".length)
  expect(typing!.each!.filter(({ low }) => low === true)).toHaveLength(2)
  expect(typing!.each!.every(({ at }) => at >= 1 && at <= 5.05)).toBe(true)
})

it("ticks while a number runs, and rings when it stands", () => {
  const cues = heard({ "n:6": [{ at: 1, for: 2, from: { count: 0 } }] })
  expect(said(cues)).toEqual(["tick", "ding"])
  expect(cues[1]!.at).toBeGreaterThan(cues[0]!.each!.at(-1)!.at)
  expect(cues[1]!.at).toBeLessThanOrEqual(3)
})

it("hears a layer land where it stops, on its own side, before a slow curve has quite ended", () => {
  const [land, ...more] = heard({ "n:2": [{ at: 1, for: 2, from: { x: -900 } }] })
  expect(more).toEqual([])
  expect(land).toMatchObject({ sound: "land", layer: "n:2", move: 1 })
  expect(land!.at).toBeGreaterThan(1.5)
  expect(land!.at).toBeLessThan(3)
  const right = heard({ "n:1": [{ at: 1, for: 1, from: { y: 300 } }] })
  expect(right[0]!.pan).toBeLessThan(land!.pan!)
})

it("hears a layer land that has left its frame, and not one that goes behind the frame's edge", () => {
  const framed = { layers: [{ ...card, clip: true }] }
  const leaves = { at: 1, for: 1, to: { x: 900 } } as const
  expect(said(heard({ "r:0": [{ ...leaves, out: true }] }, framed))).toEqual(["land"])
  expect(said(heard({ "r:0": [leaves] }, framed))).toEqual(["swish"])
})

it("says nothing for a fade, a small nudge, a press that gives way, or a pointer on its way", () => {
  const quiet: Said = {
    "n:2": [{ at: 1, for: 1, from: { opacity: 0, y: 20 } }],
    "n:1": [{ at: 4, for: 0.2, to: { scale: 0.96 }, back: true }],
    "n:3": [
      { at: 2, for: 1, to: { on: on("n:2") } },
      { at: 3, for: 1, to: { on: on("n:1") }, press: true },
    ],
  }
  expect(heard(quiet)).toMatchObject([{ at: 4, sound: "click", loud: 1, layer: "n:3", move: 2 }])
})

it("sets a dragged card down, and does not land it in the air", () => {
  const drag: Move["steps"] = [
    { at: 0, lift: 0 },
    { at: 0.2, lift: 20 },
    { at: 1.4, x: 0, y: -150, lift: 20 },
  ]
  const cues = heard({
    "n:1": [
      { at: 1, steps: drag },
      { at: 2.4, for: 0.3, to: { x: 0, y: -150, lift: 0 } },
    ],
  })
  expect(said(cues)).toEqual(["drop"])
  expect(cues[0]!.at).toBeCloseTo(2.7)
})

it("plays rows that come one by one as one run", () => {
  const run = { at: 1, for: 0.5, by: "child" as const, every: 0.3, from: { x: 200, opacity: 0 } }
  const cues = heard({ "n:2": [run] })
  expect(cues).toMatchObject([{ sound: "land", layer: "n:2", move: 1 }])
  expect(cues[0]!.each).toHaveLength(3)
})

it("passes with the camera, and only when it flies", () => {
  const camera = [
    { at: 1, for: 1, see: on("n:1") },
    { at: 4, for: 4, x: 210, y: 830, w: 300, feel: "even" as const },
  ]
  expect(heard({}, { timing: { beats: 8, camera } })).toMatchObject([{ at: 1, sound: "swish", long: 1 }])
})

it("rings the name of the last shot, and no other", () => {
  const arrives: Said = { "n:4": [{ at: 1, for: 1, from: { y: 200, mask: true } }] }
  const before = shotOf({}, { id: "s:0" })
  expect(said(heard(arrives, {}, before))).toEqual(["land"])
  expect(heard(arrives, {}, before, true)).toMatchObject([{ sound: "name", layer: "n:4", move: 1 }])
  expect(heard({}, {}, before, true)).toMatchObject([{ at: 0, sound: "name" }])
  expect(heard({}, { layers: [button, ask] }, before, true)).toEqual([])
})

it("rings the name when the camera has come to it", () => {
  const camera = [
    { at: 0, x: 200, y: 830, w: 400 },
    { at: 4, x: 960, y: 500, w: 1920, for: 2 },
  ]
  const cues = heard({}, { timing: { beats: 8, camera } })
  expect(said(cues)).toEqual(["swish"])
  const [, bell] = heard({}, { timing: { beats: 8, camera } }, shotOf({}, { id: "s:0" }), true)
  expect(bell).toMatchObject({ sound: "name" })
  expect(bell!.at).toBeGreaterThan(4.5)
  expect(bell!.at).toBeLessThan(6)
})

it("leaves a slow drift and a speck without a sound", () => {
  const drift = { at: 0, for: 8, feel: "even" as const, from: { x: -400 } }
  const speck = layer("n:9", 900, 500, 12, 12)
  const flies = { at: 1, for: 1, from: { x: -900 } }
  expect(heard({ "n:2": [drift], "n:9": [flies] }, { layers: [card, speck] })).toEqual([])
})

it("lets a move change its sound or be silent, also the name and the join", () => {
  const land = { at: 1, for: 1, from: { x: -900 } }
  expect(said(heard({ "n:2": [{ ...land, sound: "none" }] }))).toEqual([])
  const [asLand, asGlass] = ["land", "glass"].map((sound) => heard({ "n:2": [{ ...land, sound }] }))
  expect(asGlass).toMatchObject([{ at: asLand![0]!.at, sound: "glass", layer: "n:2", move: 1 }])
  const before = shotOf({}, { id: "s:0" })
  const silent: Said = { "n:4": [{ at: 1, for: 1, from: { y: 200, mask: true }, sound: "none" }] }
  expect(heard(silent, {}, before, true)).toEqual([])
  const chosen = heard(
    {
      ...silent,
      "n:4": [{ at: 1, for: 1, from: { y: 200, mask: true } }],
      "n:5": [{ at: 3, for: 1, from: { opacity: 0 }, sound: "name" }],
    },
    {},
    before,
    true,
  )
  expect(chosen).toMatchObject([
    { sound: "land", layer: "n:4" },
    { at: 3.6, sound: "name", loud: 1, layer: "n:5" },
  ])
  const timing = { beats: 8, join: { how: "push" as const } }
  expect(said(heard({}, { timing }, before))).toEqual(["swish"])
  expect(said(heard({}, { timing: { ...timing, sound: "none" } }, before))).toEqual([])
  expect(heard({}, { timing: { ...timing, sound: "hit" } }, before)).toMatchObject([{ at: 0, sound: "hit" }])
})

it("hears things that arrive together once", () => {
  const land = { at: 1, for: 1, from: { x: -900 } }
  const stacked = [card, layer("n:7", 610, 210, 780, 480), layer("n:8", 600, 210, 780, 470)]
  const cues = heard({ "n:2": [land], "n:7": [land], "n:8": [land] }, { layers: stacked })
  expect(said(cues)).toEqual(["land"])
})

it("lands at each stop of a long move, and is silent while the move rests", () => {
  const steps = [
    { at: 0, x: -900 },
    { at: 1, x: -900 },
    { at: 2, x: 0 },
    { at: 5, x: 0 },
    { at: 6, x: -900, y: 1200 },
  ]
  const cues = heard({ "n:2": [{ at: 0, steps }] })
  expect(said(cues)).toEqual(["land", "swish"])
  expect(cues[0]!.at).toBeGreaterThan(1.2)
  expect(cues[0]!.at).toBeLessThan(2.1)
  expect(cues[1]!.at).toBeCloseTo(5, 1)
  const [there, home] = heard({ "n:2": [{ at: 1, for: 2, to: { x: 400 }, back: true }] })
  expect(there!.at).toBeLessThan(3)
  expect(home!.at).toBeGreaterThan(4)
})

it("keeps the name's bell where the name lands, whatever small thing it does later", () => {
  const before = shotOf({}, { id: "s:0" })
  const lands = { at: 1, for: 1, from: { y: 300 } }
  const [bell, ...more] = heard({ "n:4": [lands, { at: 3, for: 4, to: { scale: 1.05 } }] }, {}, before, true)
  expect(more).toEqual([])
  expect(bell).toMatchObject({ sound: "name", move: 1 })
  expect(bell!.at).toBeLessThan(2)
  const typed: Said = { "n:4": [{ at: 1, for: 3, from: { typed: 0 } }] }
  const [keys, end] = heard(typed, {}, before, true)
  expect(end).toMatchObject({ at: keys!.each!.at(-1)!.at, sound: "name" })
})

it("rings no name while the film still has something to do, or long before its end", () => {
  const lands: Said = { "n:4": [{ at: 0.5, for: 1, from: { y: 300 } }] }
  const presses: Said = { "n:3": [{ at: 4, for: 1, to: { on: on("n:1") }, press: true }] }
  expect(said(heard({ ...lands, ...presses }, {}, undefined, true))).toEqual(["land", "click"])
  expect(said(heard(lands, { timing: { beats: 24 } }, undefined, true))).toEqual(["land"])
})

it("silences what was heard, and does not bring up what it covered", () => {
  const land = { at: 1, for: 1, from: { x: -900 } }
  const stacked = [card, layer("n:7", 610, 210, 780, 480)]
  const shown = heard({ "n:2": [land], "n:7": [land] }, { layers: stacked })
  const mute = { ...land, sound: "none" }
  const silent = shown[0]!.layer === "n:2" ? { "n:2": [mute], "n:7": [land] } : { "n:2": [land], "n:7": [mute] }
  expect(heard(silent, { layers: stacked })).toEqual([])
})

it("hears quick presses, a scroll and a menu that opens, and cuts a run at the end of its shot", () => {
  const press = (at: number, id: string) => ({ at, for: 0.4, to: { on: on(id) }, press: true })
  expect(said(heard({ "n:3": [press(1, "n:1"), press(1.4, "n:2")] }))).toEqual(["click", "click"])
  expect(said(heard({ "n:2": [{ at: 1, for: 1, to: { scroll: 900 } }] }))).toEqual(["swish"])
  const opens = { at: 1, for: 0.5, from: { opacity: 0, scale: 0.92 } }
  expect(said(heard({ "n:2": [opens] }))).toEqual(["pop"])
  const [keys] = heard({ "n:5": [{ at: 6, for: 4, from: { typed: 0 } }] })
  expect(keys!.each!.at(-1)!.at).toBeLessThan(8)
})

it("draws no air for a join into the first shot", () => {
  expect(heard({}, { timing: { beats: 8, join: { how: "push" } } })).toEqual([])
})

it("silences one thing, and leaves its neighbours as they were", () => {
  const leaves = { at: 1, for: 1, to: { x: -2400 } }
  const cues = heard({ "n:2": [{ ...leaves, sound: "none" }], "n:1": [leaves] })
  expect(cues).toMatchObject([{ sound: "swish", layer: "n:1" }])
  const fades = { opacity: 0, scale: 0.95 }
  expect(heard({ "n:2": [{ at: 1, for: 1, from: fades }] })).toEqual([])
})

it("hears rows come, rest and go", () => {
  const steps = [
    { at: 0, x: -1500 },
    { at: 1, x: 0 },
    { at: 4, x: 0 },
    { at: 5, x: -1500 },
  ]
  const cues = heard({ "n:2": [{ at: 0, by: "child", every: 0.2, steps }] })
  expect(said(cues)).toEqual(["land", "swish"])
  expect(cues[0]!.each).toHaveLength(3)
  expect(cues[1]!.at).toBeCloseTo(4, 0)
})

const typing = { at: 1, for: 2, feel: "even" as const, from: { typed: 0 } }
const flies = { at: 4, for: 1, from: { x: -900 } }

it("plays the sound of a move louder, softer, earlier or later, and another one if asked", () => {
  const [plain] = heard({ "n:2": [flies] })
  expect(plain).toMatchObject({ sound: "land" })
  const [moved] = heard({ "n:2": [{ ...flies, sound: { loud: 0.5, plus: -0.5 } }] })
  expect(moved).toMatchObject({ sound: "land", at: plain!.at - 0.5, loud: plain!.loud / 2 })
  expect(heard({ "n:2": [{ ...flies, sound: { play: "glass", plus: 1 } }] })).toMatchObject([
    { sound: "glass", at: plain!.at + 1, loud: 0.8 },
  ])
  const [keys, later] = [undefined, { plus: 0.5 }].map((sound) =>
    heard({ "n:5": [sound === undefined ? typing : { ...typing, sound }] }),
  )
  expect(later![0]!.each!.map(({ at }) => at - 0.5)).toEqual(keys![0]!.each!.map(({ at }) => expect.closeTo(at, 6)))
  for (const sound of [{ loud: 0 }, { play: "none", loud: 2 }])
    expect(heard({ "n:2": [{ ...flies, sound }] })).toEqual([])
})

it("still rings the name when its move only says how loud", () => {
  const rises = { at: 2, for: 1, from: { y: 300, opacity: 0 } }
  const rung = heard({ "n:4": [{ ...rises, sound: { loud: 0.4 } }] }, {}, undefined, true)
  expect(rung).toMatchObject([{ sound: "name", loud: 0.4 }])
})

it("adds sounds to a shot, on a beat or beside a move", () => {
  const sounds = [
    { play: "breath", at: 0.5, loud: 0.5 },
    { play: "rise", before: { layer: on("n:2"), move: 1 }, plus: -1 },
    { play: "glass", after: { layer: on("n:2") } },
    { play: "hit", with: { layer: on("n:9") } },
    { play: "land", at: 4.9 },
    { play: "drop", at: 9 },
  ]
  const cues = heard({ "n:2": [{ ...flies, sound: "none" }] }, { timing: { beats: 8, sounds } })
  expect(cues.map(({ sound, at }) => [sound, at])).toEqual([
    ["breath", 0.5],
    ["rise", 3],
    ["land", 4.9],
    ["glass", 5],
  ])
  expect(cues[0]).toMatchObject({ loud: 0.4, by: "shot" })
  expect(cues[3]).toMatchObject({ layer: "n:2", pan: expect.any(Number) })
})

it("silences or changes the air of one camera move and of a join", () => {
  const camera = (sound?: string) => [
    { at: 1, x: 200, y: 200, w: 300, ...(sound === undefined ? {} : { sound }) },
    { at: 5, x: 960, y: 540, w: 1920 },
  ]
  const flown = (sound?: string) => heard({}, { timing: { beats: 8, camera: camera(sound) } })
  expect(flown().map(({ at }) => at)).toEqual([1, 5])
  expect(flown("none").map(({ at }) => at)).toEqual([5])
  expect(flown("land")).toMatchObject([
    { sound: "land", at: 2, by: "camera" },
    { sound: "swish", at: 5 },
  ])
  const leaving = { "n:2": [{ at: 1.1, for: 0.6, to: { x: 2400 } }] }
  const beneath = (sound?: string) => heard(leaving, { timing: { beats: 8, camera: camera(sound) } })
  expect(beneath()).toMatchObject([
    { at: 1, by: "camera" },
    { at: 5, by: "camera" },
  ])
  expect(beneath("none")).toMatchObject([{ at: 5, by: "camera" }])
  const cutting = [
    { at: 2, x: 200, y: 200, w: 300, feel: "cut", sound: "hit" },
    { at: 2, x: 900, y: 500, w: 1700, sound: "glass" },
  ]
  expect(heard({}, { timing: { beats: 8, camera: cutting as never } })).toMatchObject([
    { sound: "hit", at: 2 },
    { sound: "glass", at: 3 },
  ])
  const crossed = (more: object) => {
    const timing = {
      beats: 8,
      ...more,
      join: { how: "push" as const, ...("join" in more ? (more.join as object) : {}) },
    }
    return heard({}, { timing }, shotOf({}))
  }
  expect(crossed({})).toMatchObject([{ sound: "swish", at: -0.5 }])
  expect(crossed({ join: { sound: "none" } })).toEqual([])
  expect(crossed({ join: { sound: "hit" } })).toMatchObject([{ sound: "hit", at: 0, by: "join" }])
  expect(crossed({ sound: "none", join: { sound: "rise" } })).toMatchObject([{ sound: "rise", at: -0.5 }])
})

it("gives a camera move that waits for a layer its own sound, when that move starts", () => {
  const camera = [{ at: 0, after: { layer: "n:2" as never, move: 1 }, plus: 1, x: 200, y: 200, w: 300 }]
  const moves: Said = { "n:2": [{ at: 1, for: 1, to: { opacity: 0.9 } }] }
  const flown = (sound?: string) =>
    heard(moves, { timing: { beats: 8, camera: camera.map((look) => ({ ...look, ...(sound && { sound }) })) } })
  expect(flown()).toMatchObject([{ at: 3, sound: "swish", by: "camera" }])
  expect(flown("none")).toEqual([])
  expect(flown("hit")).toMatchObject([{ at: 4, sound: "hit", by: "camera" }])
})

it("treats a move at no loudness as silent, so its neighbour is still heard", () => {
  const leaves = (x: number, sound?: Move["sound"]) => [{ at: 1, for: 0.6, to: { x }, ...(sound && { sound }) }]
  const heardWith = (sound?: Move["sound"]) => heard({ "n:2": leaves(2400, sound), "n:4": leaves(-1400) })
  expect(heardWith({ loud: 0 })).toEqual(heardWith("none"))
  expect(heardWith({ play: "swish", loud: 0 })).toEqual(heardWith("none"))
  const timing = { beats: 8, sounds: [{ play: "glass", at: 3, loud: 0 }] }
  expect(heard({}, { timing })).toEqual([])
})

it("keeps the rhythm of typing that is moved before the first beat", () => {
  const typed = (sound?: Move["sound"]) => [
    { at: 2, for: 2, to: { typed: 1 }, from: { typed: 0 }, ...(sound && { sound }) },
  ]
  const beats = (sound?: Move["sound"]) => heard({ "n:5": typed(sound as never) })[0]!.each!.map(({ at }) => at)
  const [usual, early] = [beats(), beats({ plus: -100 })]
  expect(early[0]).toBe(0)
  for (const [at, beat] of early.entries()) expect(beat).toBeCloseTo(usual[at]! - usual[0]!)
})

it("keeps a join silent beside the shot's own sound without hiding a layer that leaves", () => {
  const leaves = { "n:2": [{ at: 0, for: 0.6, to: { x: 2400 } }] }
  const beside = (sound?: string) => {
    const join = { how: "push" as const, for: 0.2, ...(sound === undefined ? {} : { sound }) }
    return heard(leaves, { timing: { beats: 8, sound: "hit", join } }, shotOf({}))
  }
  expect(beside("none")).toEqual(beside())
  expect(heard({}, { timing: { beats: 8, join: { how: "push", sound: "hit" } } })).toEqual([])
})

it("hears rows tied to the first as one run, which the first one's sound changes as a whole", () => {
  const from = { x: 200, opacity: 0 }
  const row = (plus: number, more: object = {}) => [
    { with: { layer: on("r:0"), move: 1 }, plus, for: 0.5, from, ...more },
  ]
  const all = (lead: object = {}, last: object = {}): Said => ({
    "r:0": [{ at: 1, for: 0.5, from, ...lead }],
    "r:1": row(0.3),
    "r:2": row(0.6, last),
  })
  const [run, ...more] = heard(all())
  expect(more).toEqual([])
  expect(run).toMatchObject({ sound: "land", layer: "r:0", move: 1 })
  expect(run!.each).toHaveLength(3)
  expect(heard(all({ sound: "none" }))).toEqual([])
  expect(heard(all({ sound: { loud: 0.5 } }))[0]!.loud).toBeCloseTo(run!.loud / 2)
  const [two, own] = [heard(all({}, { sound: "ding" })), heard(all({}, { from: { x: 300 } }))]
  expect(said(two)).toContain("ding")
  expect(own.map(({ layer }) => layer)).toEqual(["r:0", "r:1", "r:2"])
})

it("clicks when a layer gives way by itself, keeps its other sounds, and clicks on the last beat of a shot", () => {
  const gives = { for: 0.1, back: true, press: "own", to: { scale: 0.96 } } as const
  const moves: Said = {
    "n:1": [
      { at: 0, for: 1, from: { x: -500 } },
      { at: 2, ...gives },
    ],
  }
  expect(said(heard(moves))).toEqual(["land", "click"])
  expect(said(heard({ ...moves, "n:2": [{ at: 2, ...gives }] }))).toEqual(["land", "click"])
  const softer: Said = { "n:1": moves["n:1"]!.map((move, at) => (at === 1 ? { ...move, sound: { loud: 0.5 } } : move)) }
  expect(heard(softer)).toMatchObject([{ sound: "land" }, { sound: "click", loud: 0.5 }])
  expect(said(heard(moves, { timing: { beats: 2.1 } }))).toEqual(["land", "click"])
})

it("keeps the time of a layer that is hidden, without its sound", () => {
  const moves: Said = {
    "n:3": [{ at: 2, for: 0.5, press: true, to: { on: on("n:1") } }],
    "n:4": [{ after: { layer: on("n:3"), move: 1 }, plus: 1, for: 1, to: { x: 40 } }],
  }
  const whole = shotOf(moves)
  const { "n:3": unseen, ...motion } = whole.motion
  const layers = whole.layers.filter(({ id }) => id !== "n:3")
  const plan = planOf({ ...whole, layers, motion, unseen: { "n:3": unseen! } })
  expect(plan.spans).toEqual(new Map([["n:4", new Map([[1, { start: 3.5, end: 4.5 }]])]]))
  expect(plan.faults).toEqual([])
  expect(plan.shot.sounds?.filter(({ sound }) => sound === "click")).toEqual([])
  expect(planOf(whole).shot.sounds?.filter(({ sound }) => sound === "click")).toHaveLength(1)
})
