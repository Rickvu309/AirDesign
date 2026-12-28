import { expect, it, test } from "vitest"
import { layer } from "../testing/flat-film.js"
import { geistFace, laidText } from "../testing/laid-text.js"
import { hexOf } from "./hex.js"
import { playedOf } from "./played.js"
import type { CameraKey, FlatShot, Key, MovingGround, Track } from "./shot.js"
import { stillOf } from "./still.js"

const typeface = await geistFace()
const shot = (more: Partial<FlatShot> = {}): FlatShot => ({
  id: "one",
  beats: 10,
  size: { w: 1920, h: 1080 },
  ground: null,
  layers: [
    layer("page", [0, 0, 900, 900], { children: [layer("row", [0, 0, 90, 90]), layer("send", [0, 90, 90, 90])] }),
  ],
  motion: {},
  camera: [],
  ...more,
})
const restsIn = (more: Partial<FlatShot>, spans: readonly (readonly [number, number])[]) => {
  const still = stillOf(playedOf(shot(more)))
  return spans.map(([from, to]) => still(from, to))
}
const moving = (track: Track, on = "send"): Partial<FlatShot> => ({ motion: { [on]: [track] } })
const wide = { x: 960, y: 540, w: 1920 }

it("rests before, between and after moves, and never while one touches the picture", () => {
  const keys = [
    { at: 2, x: 0 },
    { at: 3, x: 80 },
    { at: 5, x: 80 },
    { at: 6, x: 0 },
  ]
  const spans = [
    [0, 1.9],
    [1.9, 2.1],
    [2.4, 2.5],
    [2.9, 3.1],
    [3.1, 4.9],
    [5.5, 5.6],
    [6.1, 9],
  ] as const
  expect(restsIn(moving({ keys }), spans)).toEqual([true, false, false, false, true, false, true])
})

it("a cut changes the picture at one moment, not on the way there", () => {
  const keys = [
    { at: 1, opacity: 0 },
    { at: 4, opacity: 1, ease: "cut" as const },
  ]
  expect(
    restsIn(moving({ keys }), [
      [1, 3.9],
      [3.9, 4.1],
      [4.1, 5],
    ]),
  ).toEqual([true, false, true])
})

test.each<[string, Track, on?: string]>([
  [
    "each letter",
    {
      by: "letter",
      each: 0.5,
      keys: [
        { at: 0, y: 9 },
        { at: 1, y: 0, text: "eight ch" },
      ],
    },
  ],
  [
    "each child",
    {
      by: "child",
      each: 2,
      keys: [
        { at: 0, y: 9 },
        { at: 1, y: 0 },
      ],
    },
    "page",
  ],
  [
    "its own delays",
    {
      by: "word",
      delays: [0, 3],
      keys: [
        { at: 0, y: 9 },
        { at: 1, y: 0 },
      ],
    },
  ],
])("waits for the last one when %s starts later", (_, track, on) => {
  expect(
    restsIn(moving(track, on), [
      [2.5, 2.6],
      [6, 7],
    ]),
  ).toEqual([false, true])
})

it("counts the letters that another move, a count or a bullet brings", () => {
  const fades: Track = {
    by: "letter",
    each: 0.1,
    keys: [
      { at: 0, opacity: 1 },
      { at: 1, opacity: 0 },
    ],
  }
  const send = layer("send", [0, 0, 90, 90])
  const run = laidText(typeface, [["ten"]], { id: "send", size: 40, color: hexOf([0, 0, 0]), wide: 400 }).text!
  const bullets = { ...run, lines: run.lines.map((line) => ({ ...line, label: { run: line.runs[0]!, x: 0 } })) }
  const resting = (more: Partial<FlatShot>) =>
    restsIn(more, [
      [1.5, 1.52],
      [9, 9.5],
    ])
  const said = (key: Partial<Key>): Partial<FlatShot> => ({ motion: { send: [{ keys: [{ at: 0, ...key }] }, fades] } })
  expect(resting(said({ text: "twelve chars" }))).toEqual([false, true])
  expect(resting(said({ count: 1234567 }))).toEqual([false, true])
  const given = { by: "child" as const, keys: [{ at: 0, text: "twelve chars" }] }
  expect(resting({ motion: { page: [given], send: [fades] } })).toEqual([false, true])
  expect(resting({ ...moving(fades), layers: [{ ...send, text: run }] })).toEqual([true, true])
  expect(resting({ ...moving(fades), layers: [{ ...send, text: bullets }] })).toEqual([false, true])
})

it("a layer that takes hold of another by a cut may change its place in the pile when the wait begins", () => {
  const keys = [
    { at: 2, on: { layer: "page", x: 0, y: 0 } },
    { at: 6, on: { layer: "row", x: 0, y: 0 }, ease: "cut" as const },
  ]
  expect(
    restsIn(moving({ keys }), [
      [1.9, 2.1],
      [2.1, 5.9],
      [5.9, 6.1],
    ]),
  ).toEqual([false, true, false])
})

it("keys that are out of order are never called still", () => {
  const keys = [
    { at: 0, x: 0 },
    { at: 5, x: 900 },
    { at: 3, x: 0 },
    { at: 4, x: 0 },
  ]
  expect(restsIn(moving({ keys }), [[1, 1.1]])).toEqual([false])
})

it("an x that moves on past a key that only holds y is still moving", () => {
  const keys = [
    { at: 1, x: 0, y: 0 },
    { at: 2, y: 40 },
    { at: 3, y: 40 },
    { at: 4, x: 90 },
  ]
  expect(restsIn(moving({ keys }), [[2.4, 2.5]])).toEqual([false])
})

it("a layer that lets go of another is moving until it stands alone", () => {
  const keys = [
    { at: 1, on: { layer: "row", x: 0, y: 0 } },
    { at: 3, x: 0, y: 0 },
  ]
  expect(
    restsIn(moving({ keys }), [
      [0, 0.9],
      [2, 2.1],
      [3.1, 4],
    ]),
  ).toEqual([true, false, true])
})

it("a caret that rests goes on blinking", () => {
  const keys = [
    { at: 0, typed: 0 },
    { at: 1, typed: 1 },
  ]
  expect(
    restsIn(moving({ keys, caret: true }), [
      [2.1, 2.9],
      [2.9, 3.1],
    ]),
  ).toEqual([true, false])
  expect(restsIn(moving({ keys: [{ at: -3, typed: 1 }], caret: true }), [[8.9, 9.1]])).toEqual([false])
})

test.each<[string, readonly CameraKey[], number, boolean]>([
  [
    "moves",
    [
      { at: 0, ...wide },
      { at: 2, ...wide, w: 900 },
    ],
    1,
    false,
  ],
  [
    "has arrived",
    [
      { at: 0, ...wide },
      { at: 2, ...wide, w: 900 },
    ],
    2.5,
    true,
  ],
  [
    "looks twice at a layer that rests",
    [
      { at: 5, see: ["send"] },
      { at: 7, see: ["send"] },
    ],
    6,
    true,
  ],
  [
    "looks again after the layer moved",
    [
      { at: 0, see: ["send"] },
      { at: 7, see: ["send"] },
    ],
    6,
    false,
  ],
  ["follows, just after the layer stopped", [{ at: 0, see: ["send"], follow: true }], 4.2, false],
  ["follows a layer that has long stopped", [{ at: 0, see: ["send"], follow: true }], 5, true],
])("a camera that %s", (_, camera, beat, rests) => {
  const keys = [
    { at: 3, x: 0 },
    { at: 4, x: 200 },
  ]
  expect(restsIn({ camera, ...moving({ keys }) }, [[beat, beat + 0.1]])).toEqual([rests])
})

it("a layer that leaves its frame and one that comes back change the picture", () => {
  expect(
    restsIn({ out: [{ layer: "send", from: 2, to: 4 }] }, [
      [1.9, 2.1],
      [2.1, 3.9],
      [3.9, 4.1],
    ]),
  ).toEqual([false, true, false])
})

test.each<[MovingGround["look"], readonly boolean[]]>([
  ["plain", [true, false, true]],
  ["flow", [false, false, false]],
  ["dots", [false, false, false]],
])("a ground that is %s", (look, rests) => {
  const ground = {
    kind: "moving",
    look,
    colors: [hexOf([255, 255, 255])],
    turns: [{ at: 2, beats: 1, colors: [hexOf([0, 0, 0])] }],
  } as const
  expect(
    restsIn({ ground }, [
      [0, 1],
      [2.4, 2.5],
      [4, 5],
    ]),
  ).toEqual(rests)
})

it("a join and what is carried over keep the start and the end of a shot moving", () => {
  const before = shot({ id: "before" })
  const next = shot({ id: "next", join: { how: "fade", beats: 2, ease: "soft" } })
  const same = { pairs: [{ from: "row", to: "row", at: 1, beats: 3 }], beats: 2, ease: "soft" } as const
  expect(
    restsIn({ before, same, next }, [
      [3.8, 3.9],
      [4.1, 8.9],
      [8.9, 9.1],
    ]),
  ).toEqual([false, true, false])
})
