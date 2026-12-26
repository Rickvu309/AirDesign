import { identityMatrix, multiplyMatrix } from "@airdesign/doom"
import { expect, it } from "vitest"
import { layer } from "../testing/flat-film.js"
import { around, cornersIn, sightMatrix } from "./geometry.js"
import { hexOf } from "./hex.js"
import { moverOf } from "./motion.js"
import { posed } from "./posed.js"
import type { FlatShot } from "./shot.js"
import { sighterOf } from "./sight.js"

const page = layer("page", [200, 100, 1500, 900], {
  children: [layer("send", [1200, 800, 160, 60]), layer("row", [100, 200, 900, 80])],
})
const shot = (more: Partial<FlatShot>): FlatShot => ({
  id: "close",
  beats: 6,
  size: { w: 1920, h: 1080 },
  ground: null,
  layers: [page],
  motion: {},
  camera: [],
  ...more,
})

function seen(own: FlatShot, id: string, beat: number) {
  const mover = moverOf(own)
  const outer = posed(own.layers[0]!, mover.now("page", beat), identityMatrix)
  const inner = own.layers[0]!.children.find((child) => child.id === id)!
  const { node, matrix } = posed(inner, mover.now(id, beat), outer.inside)
  const view = sightMatrix(sighterOf(own, mover)("page", beat), 1, 1080 / 1920)
  const { x, y, w, h } = around(cornersIn(multiplyMatrix(view, matrix), { x: 0, y: 0, w: node.box.w, h: node.box.h }))
  return { x: x + w / 2, y: ((y + h / 2) * 1920) / 1080, w }
}

it("puts a named layer in the middle, as large as asked, wherever it stands then", () => {
  const camera = [{ at: 1, see: ["send"], fill: 0.5 }]
  const motion = {
    page: [
      {
        keys: [
          { at: 0, x: 300 },
          { at: 1, x: 0 },
        ],
      },
    ],
  }
  for (const depth of [{}, { page: 0.4 }]) {
    const { x, y, w } = seen(shot({ camera, motion, depth }), "send", 1)
    for (const [value, wanted] of [
      [x, 0.5],
      [y, 0.5],
      [w, 0.5],
    ])
      expect(value).toBeCloseTo(wanted!, 5)
  }
})

it("keeps a layer it follows in the middle while that layer moves on", () => {
  const camera = [{ at: 0, see: ["send"], fill: 0.4, follow: true }]
  const motion = {
    send: [
      {
        keys: [
          { at: 1, x: 0 },
          { at: 5, x: -900, ease: "even" as const },
        ],
      },
    ],
  }
  const own = shot({ camera, motion })
  for (const beat of [0.2, 2, 3, 4, 5.5]) expect(seen(own, "send", beat).x, String(beat)).toBeCloseTo(0.5, 5)
  expect(Math.abs(seen(own, "send", 1).x - 0.5)).toBeLessThan(0.05)
})

it("stays within a picture behind the shot, and shows the whole design when the layer is gone", () => {
  const picture = { kind: "image", asset: "photo", fit: "fill", opacity: 1 } as const
  const corner = shot({ ground: picture, camera: [{ at: 0, see: ["send"], fill: 0.2 }] })
  const { x, y, w } = sighterOf(corner, moverOf(corner))(null, 0)
  expect(w).toBeCloseTo(800, 5)
  expect([x + w / 2 <= 1920, y + (w * 9) / 32 <= 1080]).toEqual([true, true])
  const lost = shot({
    camera: [{ at: 0, see: ["nobody"] }],
    ground: { kind: "solid", color: hexOf([0, 0, 0]), opacity: 1 },
  })
  expect(sighterOf(lost, moverOf(lost))(null, 0)).toEqual({ x: 960, y: 540, w: 1920, rotate: 0 })
})

it("measures a layer that is still popping in at the size it will have", () => {
  const popping = {
    send: [
      {
        keys: [
          { at: 1, scale: 0 },
          { at: 1.5, scale: 1 },
        ],
      },
    ],
  }
  const own = shot({ motion: popping, camera: [{ at: 1, see: ["send"], fill: 0.5 }] })
  expect(seen(own, "send", 3).w).toBeCloseTo(0.5, 5)
})

it("stays inside the layer it is told to stay within", () => {
  const own = shot({ camera: [{ at: 0, see: ["send"], fill: 0.2, within: "page" }] })
  const { x, y, w } = sighterOf(own, moverOf(own))(null, 0)
  expect([x + w / 2, y + (w * 9) / 32]).toEqual([1700, 1000])
})

it("stays inside the whole design when it is told to stay within its own shot", () => {
  const plain = { kind: "solid", color: hexOf([0, 0, 0]), opacity: 1 } as const
  const own = shot({ ground: plain, camera: [{ at: 0, see: ["send"], fill: 0.12 }] })
  const kept = { ...own, camera: [{ at: 0, see: ["send"], fill: 0.12, within: own.id }] }
  const ends = [own, kept].map((each) => {
    const { x, w } = sighterOf(each, moverOf(each))(null, 0)
    return Math.round(x + w / 2)
  })
  expect([ends[0]! > 1920, ends[1]! <= 1920]).toEqual([true, true])
})
