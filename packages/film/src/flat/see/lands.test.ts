import type { Hex, Motion, Resolved } from "@airdesign/doom"
import { beforeAll, expect, it } from "vitest"
import { lostAt } from "../../layers.js"
import { geistFace, laidText } from "../../testing/laid-text.js"
import { hexOf } from "../hex.js"
import type { Directed } from "../plan/plan.js"
import type { Typeface } from "../type-pieces.js"

let face: Typeface
beforeAll(async () => {
  face = await geistFace()
})

type Place = {
  readonly x?: number
  readonly y?: number
  readonly size?: number
  readonly ink?: readonly [number, number, number]
}
const words = (id: string, text: string, { x = 200, y = 100, size = 80, ink = [17, 17, 17] }: Place = {}): Resolved => {
  const laid = laidText(face, [[text]], { id, size, color: hexOf(ink), wide: 900 })
  return { ...laid, box: { ...laid.box, x, y, rotation: 0, flipH: false, flipV: false } }
}
const card = (y = 440, children: readonly Resolved[] = []): Resolved => ({
  ...words("card", ""),
  type: "frame",
  text: null,
  children,
  box: { x: 100, y, w: 900, h: 400, rotation: 0, flipH: false, flipV: false },
  fills: [{ kind: "solid", color: hexOf([30, 120, 70]), opacity: 1 }],
})
const filmOf = (layers: readonly Resolved[], motion: Readonly<Record<string, Motion>> = {}): readonly Directed[] => [
  {
    id: "s:1",
    size: { w: 1080, h: 1920 },
    ground: { kind: "solid", color: hexOf([255, 255, 255]), opacity: 1 },
    layers,
    timing: { beats: 4 },
    motion,
    names: {},
    color: (color) => color as Hex,
  },
]
const line = (place?: Place) => words("line", "Back on Sunday", place)
const lost = (
  was: readonly Resolved[],
  now: readonly Resolved[],
  moved: string,
  film: (layers: readonly Resolved[]) => readonly Directed[] = filmOf,
) => lostAt(film(was), film(now), 0, 120, new Set([moved]))

it("finds a line that would land behind a card, and one that would leave the picture", () => {
  expect(lost([line(), card()], [line({ y: 600 }), card()], "line")).toBe("hidden")
  expect(lost([line(), card()], [line({ x: 1200 }), card()], "line")).toBe("hidden")
  expect(lost([line(), card()], [line({ y: 250 }), card()], "line")).toBeNull()
})

it("finds a line that would land on other words, turn too small, or be covered by the card that moves", () => {
  const head = words("head", "Water my plants", { y: 1200 })
  expect(lost([line(), head], [line({ y: 1210 }), head], "line")).toBe("crowded")
  expect(lost([line(), head], [line({ size: 20 }), head], "line")).toBe("crowded")
  expect(lost([line(), card()], [line(), card(0)], "card")).toBe("crowded")
})

it("lets a card move with what it holds, and says nothing about a line that was hidden before", () => {
  const held = words("held", "Fern", { x: 60, y: 60 })
  expect(lost([card(440, [held])], [card(900, [held])], "card")).toBeNull()
  expect(lost([line({ y: 600 }), card()], [line({ y: 620 }), card()], "line")).toBeNull()
})

it("finds a line that a card covers soon after it fades in, and white words left on a white ground", () => {
  const fading = (layers: readonly Resolved[]) =>
    filmOf(layers, { card: { moves: [{ id: 1, at: 0, for: 1, from: { opacity: 0 } }] } })
  expect(lost([line(), card()], [line({ y: 600 }), card()], "line", fading)).toBe("hidden")
  const white = (place: Place) => words("line", "Back on Sunday", { ...place, ink: [255, 255, 255] })
  expect(lost([card(), white({ y: 600 })], [card(), white({ y: 1200 })], "line")).toBe("hidden")
})

it("calls small letters too small in upright only", () => {
  const wide = (layers: readonly Resolved[]) => filmOf(layers).map((shot) => ({ ...shot, size: { w: 1920, h: 1080 } }))
  expect(lost([line({ size: 60 })], [line({ size: 39 })], "line", wide)).toBeNull()
})
