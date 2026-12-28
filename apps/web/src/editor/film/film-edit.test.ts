import * as doom from "@airdesign/doom"
import { layersShot } from "@airdesign/film/layers"
import { expect, it } from "vitest"
import type { EditorClient } from "../deck-session/index"
import { byHand } from "../film-touch/index"
import { type FilmCut, isPhotoCut, readFilm } from "@/film-read/read-film"
import { layersReader } from "@/film-read/read-layers"
import { edited, filmWith, ink, layersWith, shot } from "./testing/film-file"

const reader = () => layersReader(layersShot, doom.measureWith({}), new Map())
const cutsOf = (view: doom.Doom) => readFilm(view, reader()).cuts
const id = (name: string) => name as doom.NodeId
const flat = { rotation: 0, flipH: false, flipV: false }
const words = (said: string) => doom.textFromMarkdown(said, "body")
const said = (view: doom.Doom, name: string) => doom.propOf(view.nodes.get(id(name)), "text")?.chars

const layer = (name: string, parent: string, more: Readonly<Record<string, unknown>>) => [
  { node: name, prop: "type", value: "type" in more ? more.type : "shape" },
  { node: name, prop: "parent", value: { id: parent, at: doom.orderKeyBetween(null, null) } },
  { node: name, prop: "box", value: { x: 100, y: 100, w: 400, h: 100, ...flat } },
  ...Object.entries(more).flatMap(([prop, value]) => (prop === "type" ? [] : [{ node: name, prop, value }])),
]
const carried = (as: string) => ({ moves: [{ id: 1, at: 0, for: 1, from: { as } }] })

function handOn(view: doom.Doom) {
  let now = view
  const sent: (readonly doom.Write[])[] = []
  const client = {
    view: () => now,
    push: (writes: readonly doom.Write[]) => {
      sent.push(writes)
      now = edited(
        now,
        writes.map((write) => ({ ...write, base: now.rev })),
      )
      return { ok: true }
    },
  }
  const hand = byHand(client as unknown as EditorClient, reader())
  const types = (name: string, ...drafts: readonly string[]) => {
    for (const draft of drafts) hand.push([{ node: id(name), prop: "text", value: words(draft) }])
  }
  return {
    hand,
    types,
    sent,
    view: () => now,
    said: (...names: readonly string[]) => names.map((name) => said(now, name)),
  }
}

function edits(view: doom.Doom, ...writes: readonly doom.Write[]) {
  const { hand, view: now } = handOn(view)
  hand.push(writes)
  return now()
}

function startsIn(cuts: readonly FilmCut[]) {
  return Object.fromEntries(
    cuts.flatMap((cut) =>
      isPhotoCut(cut)
        ? []
        : [...cut.spans].flatMap(([name, spans]) =>
            [...spans].map(([move, { start }]) => [`${name} ${String(move)}`, start] as const),
          ),
    ),
  )
}

const three = ["a", "b", "c"].reduce((view, name) => layersWith(view, name, 4), filmWith(shot))

const passing = edited(three, [
  ...layer("a:3", "a:1", { text: words("Paid today") }),
  ...layer("b:3", "b:1", { text: words("**Paid** today"), motion: carried("a:3") }),
  ...layer("c:3", "c:1", { text: words("Paid today"), motion: carried("b:3") }),
])

it("changes a word in every shot the thing is carried through, and keeps each shot's own look", () => {
  const next = edits(passing, { node: id("b:3"), prop: "text", value: words("Paid yesterday") })
  expect(["a:3", "b:3", "c:3"].map((name) => said(next, name))).toEqual(Array(3).fill("Paid yesterday"))
  const first = edits(passing, { node: id("a:3"), prop: "text", value: words("Paid in May") })
  expect(said(first, "c:3")).toBe("Paid in May")
  expect(doom.propOf(first.nodes.get(id("b:3")), "text")!.spans[0]).toMatchObject({ bold: true })
})

it("leaves words alone that said something else, that are not carried, or that only looked alike", () => {
  const other = edited(passing, [{ node: "c:3", prop: "text", value: words("Paid"), base: passing.rev }])
  const next = edits(other, { node: id("a:3"), prop: "text", value: words("Due today") })
  expect(["b:3", "c:3"].map((name) => said(next, name))).toEqual(["Due today", "Paid"])
  const apart = edited(passing, [{ node: "b:3", prop: "motion", value: null }])
  const alone = edits(apart, { node: id("a:3"), prop: "text", value: words("Due today") })
  expect(said(alone, "b:3")).toBe("Paid today")
})

it("finds the word inside a card that is carried on", () => {
  const cards = edited(three, [
    ...layer("a:4", "a:1", { type: "frame" }),
    ...layer("a:5", "a:4", { text: words("Invoice 2041") }),
    ...layer("b:4", "b:1", { type: "frame", motion: carried("a:4") }),
    ...layer("b:5", "b:4", { text: words("Invoice 2041") }),
  ])
  const next = edits(cards, { node: id("b:5"), prop: "text", value: words("Invoice 7") })
  expect(said(next, "a:5")).toBe("Invoice 7")
})

it("keeps typing in both shots while the words pass through what another label says", () => {
  const cards = edited(three, [
    ...layer("a:4", "a:1", { type: "frame" }),
    ...layer("a:5", "a:4", { text: words("5") }),
    ...layer("a:6", "a:4", { text: words("50") }),
    ...layer("b:4", "b:1", { type: "frame", motion: carried("a:4") }),
    ...layer("b:5", "b:4", { text: words("5") }),
    ...layer("b:6", "b:4", { text: words("50") }),
  ])
  const desk = handOn(cards)
  desk.hand.typing({ node: id("a:5") })
  desk.types("a:5", "50", "500")
  expect(desk.said("a:5", "a:6", "b:5", "b:6")).toEqual(["500", "50", "500", "50"])
})

it("takes emptied words out of both shots, saved in between or not", () => {
  for (const drafts of [[], [""]]) {
    const desk = handOn(passing)
    desk.hand.typing({ node: id("a:3") })
    desk.types("a:3", ...drafts)
    desk.hand.push([{ node: id("a:3"), prop: "parent", value: null }])
    expect(["a:3", "b:3", "c:3"].map((name) => doom.isLive(desk.view().nodes.get(id(name))))).toEqual([
      false,
      false,
      false,
    ])
  }
  const cut = edits(passing, { node: id("a:3"), prop: "parent", value: null })
  expect(doom.isLive(cut.nodes.get(id("b:3")))).toBe(true)
})

it("changes the words a move brings, and the same words in the next shot, but not the first ones", () => {
  const turning = edited(three, [
    ...layer("a:3", "a:1", { text: words("Due"), motion: { moves: [{ id: 4, at: 1, for: 1, to: { text: "Paid" } }] } }),
    ...layer("b:3", "b:1", { text: words("Paid"), motion: carried("a:3") }),
  ])
  const brought = (view: doom.Doom) => doom.propOf(view.nodes.get(id("a:3")), "motion")!.moves[0]!.to!.text
  const desk = handOn(turning)
  desk.hand.typing({ node: id("a:3"), move: { id: 4, side: "to" } })
  desk.types("a:3", "Paid i", "Paid in May")
  expect([brought(desk.view()), ...desk.said("a:3", "b:3")]).toEqual(["Paid in May", "Due", "Paid in May"])
  const back = edits(turning, { node: id("b:3"), prop: "text", value: words("Settled") })
  expect([brought(back), said(back, "a:3")]).toEqual(["Settled", "Due"])
  const first = edits(turning, { node: id("a:3"), prop: "text", value: words("Open") })
  expect([brought(first), said(first, "b:3")]).toEqual(["Paid", "Paid"])
})

it("moves a change of one word along to the word typed in its place", () => {
  const part = { words: "today" }
  const red = edited(three, [
    ...layer("a:3", "a:1", {
      text: words("Due today now"),
      motion: { moves: [{ id: 1, at: 1, part, to: { opacity: 0 } }] },
    }),
  ])
  const desk = handOn(red)
  desk.hand.typing({ node: id("a:3") })
  desk.types("a:3", "Due ", "Due to", "Due tomorrow, then today")
  const partNow = () => doom.propOf(desk.view().nodes.get(id("a:3")), "motion")!.moves[0]!.part
  expect(partNow()).toEqual({ words: "today" })
  desk.types("a:3", "Due tomorrow")
  expect(partNow()).toEqual({ words: "tomorrow" })
  desk.types("a:3", "It is due today")
  expect(partNow()).toEqual({ words: "today" })
})

const waiting = edited(three, [
  ...layer("a:6", "a:1", { type: "frame", motion: { moves: [{ id: 1, at: 1.2, for: 0.6, from: { opacity: 0 } }] } }),
  ...layer("a:7", "a:1", {
    motion: {
      moves: [
        { id: 1, after: { layer: "a:6" }, plus: 0.25, for: 0.5, from: { y: 40 } },
        { id: 2, after: { layer: "a:7", move: 1 }, for: 0.5, to: { x: 10 } },
      ],
    },
  }),
  ...layer("a:8", "a:1", {
    motion: { moves: [{ id: 1, before: { layer: "a:6", move: 1 }, for: 0.5, from: { y: 40 } }] },
  }),
  {
    node: "a:1",
    prop: "timing",
    value: { beats: 4, camera: [{ at: 0 }, { at: 0, with: { layer: "a:6", move: 1 }, plus: 0.5, w: 900, for: 1 }] },
  },
])

const away: readonly (readonly [string, doom.Write])[] = [
  ["deleted", { node: id("a:6"), prop: "parent", value: null }],
  ["hidden", { node: id("a:6"), prop: "hidden", value: true }],
]

for (const [how, write] of away)
  it(`keeps when the others move and where the camera goes after the layer they waited for is ${how}`, () => {
    const was = startsIn(cutsOf(waiting))
    const next = edits(waiting, write)
    const { "a:6 1": _gone, ...others } = was
    expect(startsIn(cutsOf(next))).toEqual(others)
    expect(was["a:7 1"]).toBeCloseTo(2.05)
    const [, look] = doom.propOf(next.nodes.get(id("a:1")), "timing")!.camera!
    expect(look).toEqual({ at: 1.7, w: 900, for: 1 })
    expect(doom.propOf(next.nodes.get(id("a:7")), "motion")!.moves[1]).toMatchObject({
      after: { layer: "a:7", move: 1 },
    })
  })

it("keeps when a sound, a colour and the camera come after the layer they waited for is deleted", () => {
  const after = { layer: "a:6", move: 1 }
  const timed = edited(waiting, [
    {
      node: "a:1",
      prop: "timing",
      value: {
        beats: 4,
        camera: [{ at: 0 }, { at: 0, with: { layer: "a:9", move: 1 }, w: 900, for: 2 }],
        sounds: [{ play: "hit", after }],
        ground: { look: "plain", colors: [ink], turns: [{ after, colors: [ink] }] },
      },
      base: waiting.rev,
    },
    ...layer("a:9", "a:1", { motion: { moves: [{ id: 1, at: 0, for: 1, from: { y: 40 } }] } }),
  ])
  const next = edits(
    timed,
    { node: id("a:6"), prop: "parent", value: null },
    { node: id("a:9"), prop: "parent", value: null },
  )
  const timing = doom.propOf(next.nodes.get(id("a:1")), "timing")!
  expect(timing.sounds).toEqual([{ play: "hit", at: 1.8 }])
  expect(timing.ground!.turns).toEqual([{ at: 1.8, colors: [ink] }])
  const looks = cutsOf(next).flatMap((cut) => (isPhotoCut(cut) ? [] : cut.looks))
  expect(looks[1]).toMatchObject({ opens: false, end: expect.closeTo(2, 1) as number })
})

it("holds the camera where it was when the thing it looks at is moved by hand", () => {
  const watched = edited(three, [
    ...layer("a:6", "a:1", {}),
    { node: "a:1", prop: "timing", value: { beats: 4, camera: [{ at: 0 }, { at: 1, for: 1, see: "a:6", fill: 0.4 }] } },
  ])
  const box = { x: 190, y: 30, w: 400, h: 100, ...flat }
  const next = edits(watched, { node: id("a:6"), prop: "box", value: box })
  const cameraOf = (view: doom.Doom) => cutsOf(view).flatMap((cut) => (isPhotoCut(cut) ? [] : cut.shot.camera))
  const [was, now] = [cameraOf(watched), cameraOf(next)]
  expect(now).toHaveLength(was.length)
  for (const [at, key] of was.entries())
    for (const name of ["x", "y", "w"] as const) expect(Object(now[at])[name]).toBeCloseTo(Object(key)[name], 2)
  const recoloured = edits(watched, { node: id("a:6"), prop: "opacity", value: 0.5 })
  expect(doom.propOf(recoloured.nodes.get(id("a:1")), "timing")!.camera![1]).toHaveProperty("see", "a:6")
})

it("adds nothing to a change that touches neither words nor what others wait for", () => {
  const write = { node: id("a:7"), prop: "opacity", value: 0.5 } as const
  const desk = handOn(waiting)
  desk.hand.push([write])
  expect(desk.sent).toEqual([[write]])
})
