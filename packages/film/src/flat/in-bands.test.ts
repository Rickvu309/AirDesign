import { identityMatrix, type Motion, type Resolved, type Timing } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { buttonAndCard } from "../testing/flat-film.js"
import { geistFace } from "../testing/laid-text.js"
import type { Brush, Layer, Tools } from "./brush.js"
import { carriedOver } from "./carried.js"
import { hexOf } from "./hex.js"
import { inBandsOf } from "./in-bands.js"
import { freeId, moverOf } from "./motion.js"
import { type Directed, planOf } from "./plan/plan.js"
import type { FlatShot } from "./shot.js"
import { sighterOf } from "./sight.js"

const wide = { w: 1920, h: 1080 }
const tall = { w: 1080, h: 1920 }
type Size = typeof wide

function bandOf(was: Size, now: Size) {
  const by = Math.min(now.w / was.w, now.h / was.h)
  const [w, h] = [(was.w * by) / now.w, (was.h * by) / now.h]
  return { by, area: { x: (1 - w) / 2, y: (1 - h) / 2, w, h } }
}

const card = (id: string, x: number, y: number, w: number, h: number): Resolved => ({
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
})
const slides: Motion = { moves: [{ id: 1, at: 0, for: 2, to: { opacity: 0.5 } }] }
const shotOf = (camera: NonNullable<Timing["camera"]>, more: Partial<Directed> = {}): Directed => ({
  id: "s:1",
  size: wide,
  ground: null,
  layers: [card("n:1", 760, 120, 400, 840), card("n:2", 1500, 700, 300, 300), card("n:3", 700, 1100, 300, 300)],
  timing: { beats: 8, camera },
  motion: { "n:1": slides },
  names: {},
  color: () => hexOf([0, 0, 0]),
  ...more,
})
const sightsOf = (said: Directed) => {
  const { shot } = planOf(said)
  const sight = sighterOf(shot, moverOf(shot))
  return [0, 1.5, 2.5, 4, 8].map((beat) => sight(null, beat))
}
const n = (id: string) => id as never

describe("a shot looked at in another format", () => {
  const see = { at: 1, for: 2 }
  const cameras = [
    ["goes to one thing", { ...see, see: n("n:1") }],
    ["goes to the corner", { ...see, see: n("n:2"), fill: 0.3 }],
    ["follows a thing", { ...see, see: n("n:2"), follow: true }],
    ["goes to a thing that waits below", { ...see, see: n("n:3") }],
    ["is given its width", { ...see, x: 900, y: 600, w: 700 }],
  ] as const
  const formats = [
    ["wide to upright", wide, tall],
    ["upright to wide", tall, wide],
  ] as const
  const all = formats.flatMap(([name, was, now]) =>
    cameras.map(([does, look]) => [name, does, was, now, look] as const),
  )

  it.each(all)("shows the same from %s when the camera %s", (_, __, was, now, look) => {
    const { by, area } = bandOf(was, now)
    const [left, top] = [area.x * now.w, area.y * now.h]
    const said = shotOf([look], { size: was })
    const smaller = said.layers.map(({ box, ...layer }) => ({
      ...layer,
      box: { ...box, x: box.x * by + left, y: box.y * by + top, w: box.w * by, h: box.h * by },
    }))
    const given = "w" in look ? { ...look, x: look.x * by + left, y: look.y * by + top, w: look.w * by } : look
    const shown = sightsOf(shotOf([given], { size: now, band: area, layers: smaller }))
    for (const [at, { x, y, w }] of sightsOf(said).entries()) {
      expect(shown[at]!.x).toBeCloseTo(x * by + left, 3)
      expect(shown[at]!.y).toBeCloseTo(y * by + top, 3)
      expect(shown[at]!.w).toBeCloseTo((w / was.w) * now.w, 3)
    }
  })
})

type Clip = { readonly top: number; readonly tall: number }

function clipsAt(shot: FlatShot, beat: number) {
  const clips = new Map<string, Clip | null>()
  let from = 0
  let clip: Clip | null = null
  const brush = {
    save() {},
    restore: () => (clip = null),
    clip: (shape: unknown) => {
      const ends = String(shape)
        .match(/-?[\d.]+/g)!
        .map(Number)
      clip = { top: from, tall: Math.round(Math.max(...ends.filter((_, at) => at % 2 === 1))) }
    },
    setTransform: (...matrix: readonly number[]) => (from = Math.round(clip === null ? matrix[5]! : from)),
  } as unknown as Brush
  const layer: Layer = { brush, sheet: {} as Layer["sheet"], region: { x: 0, y: 0, w: 1920, h: 1080 } }
  const tools = { path: (shape: string) => shape } as unknown as Tools
  const room = { width: 1920, height: 1080, outer: identityMatrix }
  inBandsOf(shot, tools, moverOf(shot))(layer, beat, room)(shot.layers, (nodes) => {
    for (const { id } of nodes) clips.set(id, clip)
  })
  return clips
}

describe("two shots of which only one is laid out", async () => {
  const strip = { x: 0, y: 0.25, w: 1, h: 0.5 }
  const [closed, whole] = [
    { top: 270, tall: 540 },
    { top: 0, tall: 1080 },
  ]
  const [first, second] = buttonAndCard(await geistFace())
  const late = { ...second.same!, pairs: second.same!.pairs.map((pair) => ({ ...pair, at: 2, beats: 1 })) }

  it("closes round the thing that crosses only as it crosses", () => {
    const { shot } = carriedOver(first, { ...second, band: strip }, late)
    expect(clipsAt(shot, 1.9).get("card")).toEqual(whole)
    expect(clipsAt(shot, 3).get("card")).toEqual(closed)
  })

  it("leaves what the shot before showed or hid as it was", () => {
    const opens = clipsAt(carriedOver({ ...first, band: strip }, second, late).shot, 0.2)
    expect(opens.get("before:rest")).toEqual(closed)
    const closes = clipsAt(carriedOver(first, { ...second, band: strip }, late).shot, 0.2)
    expect(closes.get("before:rest")).toEqual(whole)
  })

  it("cuts nothing when both are laid out", () => {
    expect([...new Set(clipsAt(carriedOver(first, second, late).shot, 0.2).values())]).toEqual([null])
  })

  it("leaves the rest of a laid out shot alone while a thing inside one of its groups arrives", () => {
    const group = { ...card("group", 0, 0, 1920, 1080), children: [card("head", 100, 20, 900, 100), ...second.layers] }
    for (const [was, now] of [
      [strip, undefined],
      [undefined, strip],
    ] as const) {
      const [before, after] = [was, now].map((band) => (band === undefined ? {} : { band }))
      const { shot } = carriedOver({ ...first, ...before }, { ...second, ...after, layers: [group] }, late)
      const own = now === undefined ? null : closed
      for (const beat of [0.6, 1.5, 2.5, 3]) expect(clipsAt(shot, beat).get("group")).toEqual(own)
      const crossing = clipsAt(shot, 1.9).get(freeId("card"))
      expect(crossing).toEqual(was === undefined ? whole : closed)
    }
  })
})

it("draws a thing once when it arrives inside another that arrives too", () => {
  const inside = (id: string, title: string, y: number): Resolved => ({
    ...card(id, 100, y, 800, 600),
    children: [card(title, 50, 50, 300, 80)],
  })
  const base = { size: tall, beats: 4, ground: null, camera: [], motion: {} }
  const before: FlatShot = {
    ...base,
    id: "s:1",
    band: { x: 0, y: 0.3, w: 1, h: 0.4 },
    layers: [inside("p1", "t1", 800)],
  }
  const group = { ...card("group", 0, 0, 1080, 1920), children: [inside("p2", "t2", 300)] }
  const pairs = [
    { from: "p1", to: "p2" },
    { from: "t1", to: "t2" },
  ]
  const { shot } = carriedOver(before, { ...base, id: "s:2", layers: [group] }, { pairs, beats: 2, ease: "even" })
  expect(shot.layers.map(({ id }) => id)).toContain(freeId("p2"))
  expect(shot.layers.map(({ id }) => id)).not.toContain(freeId("t2"))
})

it("keeps a lifted thing above the others when they are cut apart", () => {
  const shot: FlatShot = {
    ...{ id: "s:1", size: wide, beats: 4, ground: null, camera: [] },
    layers: [card("lifted", 0, 0, 9, 9), card("other", 0, 0, 9, 9)],
    motion: { lifted: [{ keys: [{ at: 0, lift: 40 }] }] },
    bands: { lifted: { from: { x: 0, y: 0.25, w: 1, h: 0.5 }, at: 0, beats: 4, ease: "even" } },
  }
  expect([...clipsAt(shot, 1).keys()]).toEqual(["other", "lifted"])
})
