import { describe, expect, it } from "vitest"
import { type CharacterSpec, figureOf } from "./character.js"
import held from "./held.json" with { type: "json" }
import type { Piece } from "./ink.js"
import { sheetBase } from "./testing/sheet.js"
import type { Flat } from "./view.js"

type Edge = readonly [Flat, Flat]

const spec = (over: Partial<CharacterSpec>): CharacterSpec => ({ ...sheetBase, ...over })
const at = (turn: number) => ({ turn, tilt: 0, lean: 0 })
const around = Array.from({ length: 24 }, (_, i) => i * 15 - 180)
const half = Array.from({ length: 12 }, (_, i) => i * 15)

const pointsOf = (d: string): readonly Flat[] => {
  const numbers = d.match(/-?\d*\.?\d+(?:e-?\d+)?/g)!.map(Number)
  return Array.from({ length: numbers.length / 2 }, (_, i): Flat => [numbers[i * 2]!, numbers[i * 2 + 1]!])
}
const edgesOf = (points: readonly Flat[]): readonly Edge[] =>
  points.map((p, i): Edge => [p, points[(i + 1) % points.length]!])
const cross = (o: Flat, a: Flat, b: Flat) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
function meeting([p, q]: Edge, [r, s]: Edge): Flat | undefined {
  const [d1, d2, d3, d4] = [cross(r, s, p), cross(r, s, q), cross(p, q, r), cross(p, q, s)]
  if (d1 * d2 > 0 || d3 * d4 > 0 || d1 === d2) return undefined
  const t = d1 / (d1 - d2)
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
}
const meetings = (a: readonly Flat[], b: readonly Flat[]) =>
  edgesOf(a).flatMap((e) =>
    edgesOf(b).flatMap((g) => {
      const met = meeting(e, g)
      return met === undefined ? [] : [met]
    }),
  )
const inside = (p: Flat, polygon: readonly Flat[]) =>
  edgesOf(polygon).reduce(
    (odd, [a, b]) =>
      a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !odd : odd,
    false,
  )
const gap = (p: Flat, [a, b]: Edge) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t)
}
const apart = (a: readonly Flat[], b: readonly Flat[]) => {
  if (meetings(a, b).length > 0) return 0
  const lines = (points: readonly Flat[]) => points.slice(1).map((p, i): Edge => [points[i]!, p])
  return Math.min(
    ...a.flatMap((p) => lines(b).map((edge) => gap(p, edge))),
    ...b.flatMap((p) => lines(a).map((edge) => gap(p, edge))),
  )
}

const dot = (a: Flat, b: Flat) => a[0] * b[0] + a[1] * b[1]
function lengthOf(points: readonly Flat[]): Flat {
  const far = (from: Flat) =>
    points.reduce((best, p) =>
      Math.hypot(p[0] - from[0], p[1] - from[1]) > Math.hypot(best[0] - from[0], best[1] - from[1]) ? p : best,
    )
  const p = far(points[0]!)
  const q = far(p)
  return [q[0] - p[0], q[1] - p[1]]
}

const strokeIndex = (kind: keyof typeof held.props, part: string) =>
  held.props[kind].strokes.findIndex(([name]) => name === part)
const heldPieces = (pieces: readonly Piece[], title: string) =>
  pieces.filter(({ bare, strokes }) => bare === true && strokes[0]?.name === title)

describe("two blades in a clash", () => {
  const duels = [
    { pose: "clash", with: "katana", title: "Katana" },
    { pose: "clash", with: "sword", title: "Western sword" },
    { pose: "parry", with: "katana", title: "Katana" },
    { pose: "lunge", with: "sword", title: "Western sword" },
  ] as const

  for (const duel of duels)
    it(`crosses at one point at every turn in ${duel.pose} with a ${duel.with}`, { timeout: 30_000 }, () => {
      for (const turn of around) {
        const { pieces } = figureOf(spec({ pose: { name: duel.pose, joints: {} }, with: duel.with, view: at(turn) }))
        const blades = heldPieces(pieces, duel.title).map(({ strokes }) => pointsOf(strokes[0]!.d))
        expect(blades, `blades at ${String(turn)}`).toHaveLength(2)
        const [a, b] = blades as [readonly Flat[], readonly Flat[]]
        const met = meetings(a, b)
        expect(apart(a, b), `blade contact at ${String(turn)}`).toBeLessThan(0.03)
        const angle = Math.abs(Math.atan2(cross([0, 0], lengthOf(a), lengthOf(b)), dot(lengthOf(a), lengthOf(b))))
        const open = Math.min(angle, Math.PI - angle) * (180 / Math.PI)
        if (open < 20) {
          expect(Math.abs(Math.abs(turn) - 90), `blades in line at ${String(turn)}`).toBeGreaterThan(60)
          continue
        }
        const spread = Math.max(...met.flatMap((p) => met.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))))
        expect(spread, `one crossing at ${String(turn)}`).toBeLessThan(0.55 / Math.sin((open * Math.PI) / 180))
      }
    })

  it("leaves lunge alone unless it is given a blade", () => {
    const alone = figureOf(spec({ pose: { name: "lunge", joints: {} } }))
    expect(Object.keys(alone.marks).some((name) => name.startsWith("partner"))).toBe(false)
    const met = figureOf(spec({ pose: { name: "lunge", joints: {} }, with: "katana" }))
    expect(Object.keys(met.marks).some((name) => name.startsWith("partner"))).toBe(true)
  })
})

describe("falling off a bicycle", () => {
  const limbs = [
    ["leftShoulder", "leftElbow", "leftWrist", "leftHand"],
    ["rightShoulder", "rightElbow", "rightWrist", "rightHand"],
    ["leftHip", "leftKnee", "leftAnkle", "leftToe"],
    ["rightHip", "rightKnee", "rightAnkle", "rightToe"],
  ] as const

  it("keeps every limb clear of every other limb at every turn", { timeout: 30_000 }, () => {
    for (const turn of half) {
      const { marks } = figureOf(spec({ pose: { name: "fallOff", joints: {} }, view: at(turn) }))
      const lines = limbs.map((limb) => limb.map((joint) => marks[joint]!))
      for (let i = 0; i < lines.length; i++)
        for (let k = i + 1; k < lines.length; k++)
          expect(apart(lines[i]!, lines[k]!), `${limbs[i]![0]} and ${limbs[k]![0]} at ${String(turn)}`).toBeGreaterThan(
            0.3,
          )
    }
  })

  it("throws the body clear of the bicycle tipping under it", { timeout: 30_000 }, () => {
    for (const turn of half) {
      const { marks } = figureOf(spec({ pose: { name: "fallOff", joints: {} }, view: at(turn) }))
      const ground = marks.ground![1]
      for (const joint of ["head", "chest", "pelvis"])
        expect(marks[joint]![1], `${joint} at ${String(turn)}`).toBeLessThan(ground - 1)
    }
  })
})

describe("an open umbrella held in the hand", () => {
  const holds: readonly Partial<CharacterSpec>[] = [
    { pose: { name: "stand", joints: {} }, holding: { right: "umbrella-open" } },
    { pose: { name: "sit", joints: {} }, holding: { right: "umbrella-open" } },
    { pose: { name: "run", joints: {} }, holding: { left: "umbrella-open" } },
    { pose: { name: "holdBoth", joints: {} }, holding: { right: "umbrella-open", left: "umbrella-open" } },
    { pose: { name: "walk", joints: {} }, holding: { right: "umbrella-open" } },
    { pose: { name: "stand", joints: {} }, holding: { left: "umbrella-open" } },
  ]
  const shaft = strokeIndex("umbrella-open", "Shaft")

  for (const hold of holds)
    it(
      `keeps the shaft off the face at every turn in ${hold.pose!.name} with the ${Object.keys(hold.holding!).join(" and ")} hand`,
      { timeout: 30_000 },
      () => {
        for (const turn of around) {
          const { pieces, marks } = figureOf(spec({ ...hold, view: at(turn) }))
          const [hx, hy] = marks.face!
          const face: readonly Flat[] = [
            [hx - 0.4, hy - 0.5],
            [hx + 0.4, hy - 0.5],
            [hx + 0.4, hy + 0.55],
            [hx - 0.4, hy + 0.55],
          ]
          const [umbrella] = heldPieces(pieces, "Umbrella open")
          const line = pointsOf(umbrella!.strokes[shaft]!.d)
          expect(meetings(line, face).length + line.filter((p) => inside(p, face)).length, `turn ${String(turn)}`).toBe(
            0,
          )
        }
      },
    )

  for (const hold of holds)
    it(
      `keeps the stretchers off the face at every turn that shows it in ${hold.pose!.name} with the ${Object.keys(hold.holding!).join(" and ")} hand`,
      { timeout: 30_000 },
      () => {
        const stretchers = strokeIndex("umbrella-open", "Stretchers")
        for (const turn of around.filter((each) => Math.abs(each) <= 90)) {
          const { pieces, marks } = figureOf(spec({ ...hold, view: at(turn) }))
          const [hx, hy] = marks.face!
          const face: readonly Flat[] = [
            [hx - 0.4, hy - 0.5],
            [hx + 0.4, hy - 0.5],
            [hx + 0.4, hy + 0.55],
            [hx - 0.4, hy + 0.55],
          ]
          const [umbrella] = heldPieces(pieces, "Umbrella open")
          const ribs = umbrella!.strokes.filter(({ d }) => d === umbrella!.strokes[stretchers]?.d)
          const spokes = ribs.flatMap(({ d }) =>
            d
              .split("M")
              .filter(Boolean)
              .map((one) => pointsOf("M" + one)),
          )
          for (const spoke of spokes)
            expect(
              edgesOf(spoke)
                .slice(0, -1)
                .flatMap((edge) => meetings([...edge], face)).length + spoke.filter((p) => inside(p, face)).length,
              `turn ${String(turn)}`,
            ).toBe(0)
        }
      },
    )
})
