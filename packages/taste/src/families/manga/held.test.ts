import { readFileSync, writeFileSync } from "node:fs"
import { pathSegments } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { shapes } from "../props/index.js"
import { type CharacterSpec, characterCaps, drawCharacter, figureOf } from "./character.js"
import held from "./held.json" with { type: "json" }
import { heldNames } from "./held.js"
import { characterLayers } from "./layers.js"
import type { PoseName } from "./poses.js"
import { sheetBase } from "./testing/sheet.js"

const file = new URL("./held.json", import.meta.url)
type Box = readonly [number, number, number, number]

const spanOf = (kind: string) => Math.max(...shapes[kind]!.box)
const drawn = (kind: string) => {
  const def = shapes[kind]!
  return def
    .draw(Object.fromEntries(Object.entries(def.params).map(([name, param]) => [name, param.default])))
    .map(({ name, d, fill, stroke, width }) => [name, d, fill ?? "", stroke ?? "", width ?? 0])
}

const boxOf = (ds: readonly string[]): Box => {
  const points = ds.flatMap((d) =>
    pathSegments(d).flatMap((s) => (s.kind === "close" ? [] : s.kind === "cubic" ? [s.c1, s.c2, s.to] : [s.to])),
  )
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
const inside = ([x, y]: readonly [number, number], [x0, y0, x1, y1]: Box, room = 0) =>
  x >= x0 - room && x <= x1 + room && y >= y0 - room && y <= y1 + room

const spec = (over: Partial<CharacterSpec>): CharacterSpec => ({ ...sheetBase, ...over })
const poses: readonly PoseName[] = ["stand", "walk", "run", "sit", "point", "swordReady"]
const turns = [-45, 0, 35, 90, 180]

describe("props in a hand", () => {
  it("keeps each held prop's art equal to the props family drawing", () => {
    const fresh = Object.fromEntries(
      Object.entries(held.props).map(([kind, each]) => [kind, { ...each, span: spanOf(kind), strokes: drawn(kind) }]),
    )
    if (process.env.HELD_WRITE === "1")
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), props: fresh }) + "\n")
    for (const kind of heldNames) {
      expect(held.props[kind].strokes, kind).toEqual(drawn(kind))
      expect(held.props[kind].span, kind).toBe(spanOf(kind))
    }
  })

  it("holds the katana's hilt in the closed hand at every pose and turn", { timeout: 60_000 }, () => {
    const wrap = held.props.katana.strokes.findIndex(([name]) => name === "Wrap")
    for (const name of poses)
      for (const turn of turns) {
        const { pieces, marks } = figureOf(
          spec({ pose: { name, joints: {} }, view: { turn, tilt: 0, lean: 0 }, holding: { right: "katana" } }),
        )
        const grip = marks.rightGrip!
        const prop = pieces.find(({ strokes }) => strokes[0]?.name === "Katana")!
        const parts = pieces.filter(({ strokes }) =>
          strokes.some(({ name }) => /^Right (palm|thumb|.* finger)$/.test(name)),
        )
        const where = `${name} at ${String(turn)}`
        expect(inside(grip, boxOf([prop.strokes[wrap]!.d])), where).toBe(true)
        expect(inside(grip, boxOf(parts.flatMap(({ strokes }) => strokes.map(({ d }) => d)))), where).toBe(true)
        expect(prop.depth, where).toBeLessThan(Math.max(...parts.map(({ depth }) => depth)))
        expect(
          parts.some(({ strokes }) => strokes.some(({ name }) => name === "Right thumb")),
          where,
        ).toBe(true)
      }
  })

  it("draws each prop in at most its share of the character's layers", { timeout: 60_000 }, () => {
    const base = characterLayers(drawCharacter(sheetBase, { w: 300, h: 600 }), 300, 600).length
    for (const kind of heldNames) {
      const strokes = drawCharacter({ ...sheetBase, holding: { right: kind } }, { w: 300, h: 600 })
      expect(characterLayers(strokes, 300, 600).length - base, kind).toBeLessThanOrEqual(characterCaps.heldLayers)
    }
  })

  it("draws nothing in a hand unless asked", () => {
    const { pieces } = figureOf(spec({ pose: { name: "swordReady", joints: {} } }))
    expect(pieces.some(({ strokes }) => strokes[0]?.name === "Katana")).toBe(false)
  })

  it("keeps an upright prop upright and puts its grip on the hand", { timeout: 30_000 }, () => {
    for (const turn of turns) {
      const { pieces, marks } = figureOf(
        spec({ view: { turn, tilt: 0, lean: 0 }, holding: { left: "school-bag", right: "cup" } }),
      )
      for (const [side, title] of [
        ["left", "School bag"],
        ["right", "Cup"],
      ] as const) {
        const prop = pieces.find(({ strokes }) => strokes[0]?.name === title)!
        const [x0, y0, x1, y1] = boxOf(prop.strokes.map(({ d }) => d))
        const [px0, py0, px1, py1] = boxOf(
          held.props[side === "left" ? "school-bag" : "cup"].strokes.map(([, d]) => String(d)),
        )
        expect((x1 - x0) / (y1 - y0)).toBeCloseTo((px1 - px0) / (py1 - py0), 1)
        expect(inside(marks[`${side}Grip`]!, [x0, y0, x1, y1], 0.02)).toBe(true)
      }
    }
  })
})
