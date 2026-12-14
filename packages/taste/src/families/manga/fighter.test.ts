import { pathSegments } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { type CharacterSpec, figureOf } from "./character.js"
import type { Piece, Stroke } from "./ink.js"
import { sheetBase } from "./testing/sheet.js"
import type { Flat } from "./view.js"

type Outfit = CharacterSpec["look"]["outfit"]
const fighter = (
  name: CharacterSpec["pose"]["name"],
  turn: number,
  outfit: Outfit = "coat",
  over: Partial<CharacterSpec> = {},
  tilt = 0,
): CharacterSpec => ({
  ...sheetBase,
  look: { ...sheetBase.look, build: "adult", outfit, hair: "short", eyes: "sharp" },
  pose: { name, joints: {} },
  view: { turn, tilt, lean: 0 },
  ...over,
})
const ring = (d: string): Flat[] =>
  pathSegments(d).flatMap((segment) => (segment.kind === "close" ? [] : [[segment.to.x, segment.to.y] as Flat]))
const holds = (d: string, [px, py]: Flat) => {
  const points = ring(d)
  let hit = false
  for (let i = 0, k = points.length - 1; i < points.length; k = i++) {
    const [a, b] = [points[i]!, points[k]!]
    if (a[1] > py !== b[1] > py && px < ((b[0] - a[0]) * (py - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
  }
  return hit
}
const painted = (stroke: Stroke) =>
  stroke.fill !== undefined &&
  stroke.name !== "Contour" &&
  !/shadow|shade|cel|fold|line|palm|finger|thumb|forearm|sleeve|knuckle/.test(stroke.name)
const surface = (pieces: readonly Piece[], point: Flat) => {
  const ordered = pieces.toSorted((a, b) => b.depth - a.depth)
  for (const piece of ordered) {
    const hit = piece.strokes.filter((stroke) => painted(stroke) && holds(stroke.d, point)).at(-1)
    if (hit !== undefined) return hit.name
  }
  return ""
}
const strokesOf = (pieces: readonly Piece[]) => pieces.flatMap((piece) => piece.strokes)
const titles = ["Left", "Right"] as const
const trousers = (name: string) => name === "Hips" || / (trouser leg|shin)$/.test(name)

describe("a fighter in a long coat", () => {
  it("opens the coat below the belt so each trouser leg shows in front of the tails", { timeout: 60_000 }, () => {
    for (const pose of ["stand", "swordReady", "lunge", "guard"] as const)
      for (const turn of [-45, 0]) {
        const { pieces, marks } = figureOf(fighter(pose, turn))
        const strokes = strokesOf(pieces)
        for (const [i, side] of (["left", "right"] as const).entries()) {
          const [hip, knee] = [marks[`${side}Hip`]!, marks[`${side}Knee`]!]
          const thigh: Flat = [(hip[0] + knee[0]) / 2, (hip[1] + knee[1]) / 2]
          const seen = surface(pieces, thigh)
          expect(trousers(seen), `${pose} ${String(turn)} ${side} shows ${seen}`).toBe(true)
          const tail = strokes.find((stroke) => stroke.name === `${titles[i]} coat tail`)
          expect(tail, `${pose} ${String(turn)} ${side} tail`).toBeDefined()
          expect(Math.max(...ring(tail!.d).map(([, y]) => y)), `${pose} ${String(turn)} ${side}`).toBeGreaterThan(
            knee[1],
          )
        }
      }
  })

  it("trails the coat tails out behind the legs in profile", () => {
    for (const turn of [90, -90]) {
      const { pieces, marks } = figureOf(fighter("stand", turn))
      const strokes = strokesOf(pieces)
      const back = -Math.sign(marks.leftToe![0] - marks.leftAnkle![0])
      const reach = (names: (name: string) => boolean) =>
        Math.max(...strokes.filter(({ name }) => names(name)).flatMap(({ d }) => ring(d).map(([x]) => back * x)))
      expect(
        reach((name) => name.endsWith("coat tail")),
        String(turn),
      ).toBeGreaterThan(reach(trousers) + 0.1)
    }
  })

  it("never draws a trouser leg as an island inside the coat", { timeout: 60_000 }, () => {
    for (const pose of ["swordReady", "lunge", "guard", "kick", "jump"] as const)
      for (const turn of [-45, 0, 90]) {
        const strokes = strokesOf(figureOf(fighter(pose, turn)).pieces)
        const coat = strokes.find((stroke) => stroke.name === "Chest")!
        for (const leg of strokes.filter((stroke) => stroke.name.endsWith("trouser leg")))
          expect(
            ring(leg.d).every((point) => holds(coat.d, point)),
            `${pose} ${String(turn)} ${leg.name}`,
          ).toBe(false)
      }
  })
})

const bulge = (d: string, from: Flat, to: Flat, inside: Flat) => {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const length = Math.hypot(dx, dy)
  let [nx, ny] = [-dy / length, dx / length]
  if ((inside[0] - from[0]) * nx + (inside[1] - from[1]) * ny > 0) [nx, ny] = [-nx, -ny]
  return Math.max(
    0,
    ...ring(d)
      .filter(([x, y]) => {
        const t = ((x - from[0]) * dx + (y - from[1]) * dy) / (length * length)
        return t > 0.1 && t < 0.5
      })
      .map(([x, y]) => (x - from[0]) * nx + (y - from[1]) * ny),
  )
}

describe("a raised sword arm", () => {
  it("runs the side of the chest straight from shoulder to hip from a low camera", { timeout: 60_000 }, () => {
    for (const outfit of ["coat", "casual"] as const)
      for (const turn of [-25, 0, 25]) {
        const { pieces, marks } = figureOf(fighter("cut", turn, outfit, {}, -20))
        const top = strokesOf(pieces).find((stroke) => stroke.name === "Chest")!
        for (const side of ["left", "right"] as const)
          expect(
            bulge(top.d, marks[`${side}Shoulder`]!, marks[`${side}Hip`]!, marks.chest!),
            `${outfit} ${String(turn)} ${side}`,
          ).toBeLessThan(0.2)
      }
  })
})

describe("a fighter's feet", () => {
  it("draws each shoe with a flat sole, a heel and a lower toe", { timeout: 60_000 }, () => {
    for (const outfit of ["coat", "casual", "suit"] as const)
      for (const turn of [90, -90]) {
        const { pieces, marks } = figureOf(fighter("stand", turn, outfit))
        const strokes = strokesOf(pieces)
        for (const [i, side] of (["left", "right"] as const).entries()) {
          const title = titles[i]
          const sole = strokes.find((stroke) => stroke.name === `${title} sole`)
          expect(sole, `${outfit} ${String(turn)} ${title} sole`).toBeDefined()
          const shoe = [sole!, strokes.find((stroke) => stroke.name === `${title} shoe`)!].flatMap(({ d }) => ring(d))
          const xs = shoe.map(([x]) => x)
          const ys = shoe.map(([, y]) => y)
          const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
          const flat = shoe.filter(([, y]) => y > bottom - (bottom - top) * 0.05).map(([x]) => x)
          expect(
            (Math.max(...flat) - Math.min(...flat)) / (right - left),
            `${outfit} ${String(turn)} ${title} flat sole`,
          ).toBeGreaterThan(0.7)
          const height = (from: number, to: number) => {
            const band = shoe.filter(([x]) => x >= from && x <= to).map(([, y]) => y)
            return Math.max(...band) - Math.min(...band)
          }
          const quarter = (right - left) / 4
          const toeRight = marks[`${side}Toe`]![0] > marks[`${side}Ankle`]![0]
          const [heel, toe] = toeRight
            ? [height(left, left + quarter), height(right - quarter, right)]
            : [height(right - quarter, right), height(left, left + quarter)]
          expect(heel, `${outfit} ${String(turn)} ${title} heel`).toBeGreaterThan(toe * 1.3)
        }
      }
  })
})

describe("two hands on one hilt", () => {
  it("draws the hilt behind both grips", { timeout: 60_000 }, () => {
    for (const row of [
      { pose: "cut" },
      { pose: "swordReady", holding: { right: "katana" } },
      { pose: "slash" },
    ] as const)
      for (const turn of [-45, 0, 90]) {
        const { pieces } = figureOf(fighter(row.pose, turn, "coat", "holding" in row ? { holding: row.holding } : {}))
        const depthOf = (name: string) => pieces.find((piece) => piece.strokes.some((s) => s.name === name))?.depth
        const [blade, left, right] = [depthOf("Katana"), depthOf("Left palm"), depthOf("Right palm")]
        expect(blade, `${row.pose} ${String(turn)}`).toBeDefined()
        expect(blade!, `${row.pose} ${String(turn)} right`).toBeLessThan(right!)
        if (row.pose !== "slash") expect(blade!, `${row.pose} ${String(turn)} left`).toBeLessThan(left!)
      }
  })
})
