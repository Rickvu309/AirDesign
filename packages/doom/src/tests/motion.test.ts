import { describe, expect, it } from "vitest"
import { duplicateWrites, pasteWrites } from "../history/index.js"
import {
  type Doom,
  foldToJson,
  isRefusal,
  type Motion,
  type NodeId,
  nodeId,
  propOf,
  readFold,
  readStoredNode,
  slidesOf,
  type Write,
} from "../model/index.js"
import { measureWith } from "../layout/index.js"
import { noPlaceholders, redactDeck } from "../redact/index.js"
import { invert } from "../testing/index.js"
import { seededDraw, testVocabulary } from "../testing/placeholder-vocabulary.js"
import { rules } from "../testing/problem-rules.js"
import { hex, ids, land, person, sampleDeck, tryLand } from "../testing/sample-deck.js"

const enters = {
  id: 1,
  at: 2,
  for: 1.5,
  feel: "snappy",
  from: { as: ids.side, y: 40, opacity: 0, blur: 12 },
  back: true,
}
const motion = {
  depth: 0.4,
  plays: { from: 2, speed: 1.5, hold: true },
  moves: [
    enters,
    {
      id: 2,
      after: { layer: ids.side, move: 1 },
      plus: -0.5,
      feel: { spring: 0.6 },
      by: "word",
      every: 0.25,
      order: "middle",
      near: ids.side,
      to: { mark: 1, markFill: { var: "accent1" }, weight: 800, text: "Acme sells more", on: ids.side },
      part: { words: "faster", nth: 2 },
      pivot: [0, 1],
      pin: [0.5, 0],
      caret: true,
      side: "left",
      press: true,
      sound: "click",
      repeat: 3,
    },
    {
      id: 4,
      at: 5,
      to: { on: ids.side, word: { words: "Acme", nth: 1 }, stay: true, x: 4 },
      bend: -0.6,
      press: "own",
      out: true,
    },
    {
      id: 3,
      with: { layer: ids.side },
      sound: { play: "land", loud: 0.5, plus: -0.25 },
      steps: [
        { at: 0, x: 0, turnY: -20 },
        { at: 1, x: 80, feel: { x1: 0.2, y1: 0, x2: 0, y2: 1.4 }, count: 47_300_000 },
        { at: 1, fill: hex(5), text: "Acme wins", on: ids.side },
      ],
    },
  ],
}
const timing = {
  beats: 8.5,
  sound: "hit",
  sounds: [
    { play: "glass", at: 4, loud: 0.5 },
    { play: "rise", before: { layer: ids.side, move: 1 }, plus: -1 },
  ],
  bed: 0.4,
  join: { how: "through", layer: ids.side, for: 1.5, feel: "whip", sound: "none" },
  camera: [
    { at: 0, x: 0, y: 0, w: 1920 },
    { at: 4, see: ids.card, fill: 0.8, feel: "heavy", sound: "none" },
    { at: 0, after: { layer: ids.card, move: 1 }, plus: 0.5, see: ids.side, also: [ids.card, ids.title], follow: true },
  ],
  ground: {
    look: "dots",
    colors: [{ var: "background" }, hex(5)],
    side: "right",
    turns: [
      { after: { layer: ids.card, move: 1 }, plus: 0.5, for: 1, feel: "soft", colors: [hex(5)], layer: ids.side },
      { at: 4, colors: [{ var: "accent1" }], side: "left" },
    ],
  },
}

const moving = (node: NodeId, value: unknown): Write => ({ node, prop: "motion", value })
const timed = (value: unknown): Write => ({ node: ids.slide, prop: "timing", value })
const shot = () => land(sampleDeck(), [moving(ids.card, motion), timed(timing)])
const wire = (value: unknown): unknown => JSON.parse(JSON.stringify(value))
const one = (more: object) => ({ moves: [{ id: 1, ...more }] })

describe("how a layer moves and how long its slide lasts", () => {
  it("stores every word of it and opens again in the tab and on the server", () => {
    const doom = shot()
    expect(propOf(doom.nodes.get(ids.card), "motion")).toEqual(motion)
    expect(propOf(doom.nodes.get(ids.slide), "timing")).toEqual(timing)
    const json = wire(foldToJson(doom)) as { nodes: Record<string, unknown>; revs: Record<string, unknown> }
    expect(wire(foldToJson(readFold(json)!))).toEqual(json)
    expect(readStoredNode(ids.card, json.nodes[ids.card], json.revs[ids.card])?.node).toMatchObject({ motion })
  })

  it("goes back to what it was on undo", () => {
    const before = land(sampleDeck(), [moving(ids.card, one({ at: 1 }))])
    const change = [moving(ids.card, motion)]
    const after = land(before, change)
    const back = invert(before, after, { once: "step", author: person, writes: change, rev: after.rev })
    expect(propOf(land(after, back).nodes.get(ids.card), "motion")).toEqual(one({ at: 1 }))
  })

  it.each([
    ["two starts", one({ at: 1, with: { layer: ids.side } })],
    ["steps beside an end", one({ steps: [{ at: 0 }, { at: 1 }], to: { x: 1 } })],
    ["two moves of one number", { moves: [enters, enters] }],
    ["a feel nobody knows", one({ feel: "wobbly" })],
    ["a curve that runs back in time", one({ feel: { x1: -1, y1: 0, x2: 0, y2: 1 } })],
    ["a tilt past 25 degrees", one({ to: { turnX: 40 } })],
    ["a value nobody knows", one({ to: { skew: 4 } })],
    ["an arc past four times its way", one({ bend: 5 })],
    ["a word of a text with no words", one({ to: { on: ids.title, word: { words: "" } } })],
    ["code", one({ to: { x: "t => t * 2" } })],
    ["a press nobody knows", one({ press: "hers" })],
    ["a sound three times as loud", one({ sound: { loud: 3 } })],
  ])("refuses %s", (_what, value) => {
    expect(isRefusal(tryLand(sampleDeck(), [moving(ids.card, value)]))).toBe(true)
  })

  it("counts a slide's length in half beats, and keeps motion off a slide and length off a layer", () => {
    expect(isRefusal(tryLand(sampleDeck(), [timed({ beats: 3.3 })]))).toBe(true)
    for (const sound of [{ play: "hit" }, { play: "hit", at: 1, after: { layer: ids.side } }, { at: 1 }])
      expect(isRefusal(tryLand(sampleDeck(), [timed({ beats: 4, sounds: [sound] })]))).toBe(true)
    expect(isRefusal(tryLand(sampleDeck(), [moving(ids.slide, motion)]))).toBe(true)
    expect(isRefusal(tryLand(sampleDeck(), [{ node: ids.card, prop: "timing", value: timing }]))).toBe(true)
  })
})

describe("a copy of layers that move with each other", () => {
  it("points at the copied layers, never back at the first ones", () => {
    const deck = shot()
    let count = 0
    const copies = duplicateWrites(deck, [ids.slide], () => nodeId(`c:${String((count += 1))}`))
    const after = land(deck, copies.writes)
    const copied = copies.writes.filter(({ prop }) => prop === "motion" || prop === "timing")
    expect(copied).toHaveLength(2)
    for (const { value } of copied)
      expect(JSON.stringify(value)).not.toMatch(new RegExp(`"(${ids.side}|${ids.card}|${ids.title})"`))
    const camera = propOf(after.nodes.get(copies.roots[0]!), "timing")!.camera!
    expect(propOf(after.nodes.get(camera[1]!.see!), "motion")?.moves).toHaveLength(4)
    expect(camera[2]!.also!.map((id) => after.nodes.get(id)?.type)).toEqual(["frame", "shape"])
  })

  it("keeps pointing at a layer that was not copied", () => {
    const deck = shot()
    const { writes } = duplicateWrites(deck, [ids.card], () => nodeId("c:1"))
    expect(writes.find(({ prop }) => prop === "motion")?.value).toEqual(motion)
  })

  it("names no layer of another file when only one of two is pasted there", () => {
    const into = sampleDeck()
    let count = 0
    const mint = () => nodeId(`c:${String((count += 1))}`)
    const { writes } = pasteWrites({ view: shot(), roots: [ids.card], sameFile: false }, into, ids.slide, mint)
    const pasted = writes.find(({ prop }) => prop === "motion")!.value as Motion
    expect(into.nodes.has(pasted.moves[1]!.after!.layer)).toBe(false)
  })
})

describe("a template made from a shot that moves", () => {
  const redacted = (more: readonly Write[] = []): Doom =>
    redactDeck(land(shot(), more), noPlaceholders, {
      keepImages: true,
      measure: measureWith({}),
      rules,
      once: "motion-redact",
      author: person,
      vocabulary: testVocabulary,
      draw: seededDraw(3),
      variables: new Set(),
      fonts: { served: () => true, fallback: { heading: "Geist", body: "Inter" } },
    }).doom

  it("keeps how it moves and none of its words or numbers", () => {
    const doom = redacted()
    const slide = slidesOf(doom)[0]!
    const camera = propOf(slide, "timing")!.camera!
    const card = propOf(doom.nodes.get(camera[1]!.see!), "motion")!
    expect(card.moves.map(({ id }) => id)).toEqual([1, 4, 3])
    expect(card.moves[1]).toEqual({
      id: 4,
      at: 5,
      to: { on: expect.any(String), stay: true, x: 4 },
      bend: -0.6,
      press: "own",
      out: true,
    })
    expect(card.moves[0]).toEqual({ ...enters, from: { ...enters.from, as: expect.any(String) } })
    for (const layer of [card.moves[0]!.from!.as!, card.moves[2]!.with!.layer, ...camera[2]!.also!])
      expect(doom.nodes.has(layer)).toBe(true)
    expect(JSON.stringify(foldToJson(doom))).not.toMatch(/acme|faster|47300000/i)
  })

  it("gives the words a text turns into their own placeholder, and one that fits when they are long", () => {
    const words = { moves: [{ id: 1, at: 1, to: { text: "©".repeat(1_000) } }] }
    const text = propOf(shot().nodes.get(ids.title), "text")!
    const doom = redacted([moving(ids.title, words), { node: ids.title, prop: "text", value: text }])
    const layer = [...doom.nodes.values()].find((node) => propOf(node, "motion")?.moves.length === 1)!
    const turned = propOf(layer, "motion")!.moves[0]!.to!.text!
    expect(turned.length).toBeGreaterThan(100)
    expect(propOf(layer, "text")!.chars.length).toBeLessThan(40)
  })
})
