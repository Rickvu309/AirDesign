import { pathSegments } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { colourFx, type Palette } from "./paint.js"
import { black, white } from "./sample-art.js"
import { fireRow } from "./testing/fire-art.js"

const fire: Palette = { ...fireRow, shadow: fireRow.dark }
const box = { w: 240, h: 320 }
const blade = "M20 40L28 36L24 280L16 276Z"
const marks = [{ name: "Katana", d: blade }]

const points = (d: string) => pathSegments(d).flatMap((s) => (s.kind === "close" ? [] : [[s.to.x, s.to.y] as const]))
const dist = (p: readonly number[], a: readonly number[], b: readonly number[]) => {
  const [dx, dy] = [b[0]! - a[0]!, b[1]! - a[1]!]
  const span = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((p[0]! - a[0]!) * dx + (p[1]! - a[1]!) * dy) / span))
  return Math.hypot(p[0]! - a[0]! - dx * t, p[1]! - a[1]! - dy * t)
}
const farthest = (d: string) => {
  const pts = points(d)
  let best = 0
  let pair = [pts[0]!, pts[1]!]
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const span = Math.hypot(pts[i]![0] - pts[j]![0], pts[i]![1] - pts[j]![1])
      if (span > best) {
        best = span
        pair = [pts[i]!, pts[j]!]
      }
    }
  return pair
}

describe("colour effects", () => {
  it("draws nothing until a kind is asked for", () => {
    expect(colourFx(marks, fire, [], box)).toEqual([])
  })

  it("locks the slash core to the blade", () => {
    const core = colourFx(marks, fire, ["slash"], box).find((stroke) => stroke.name === "Slash core")
    expect(core?.color).toBe(white)
    const [a, b] = farthest(core!.d)
    expect(dist([20, 40], a!, b!)).toBeLessThan(24)
    expect(dist([24, 280], a!, b!)).toBeLessThan(24)
    const body = colourFx(marks, fire, ["slash"], box).find((stroke) => stroke.name === "Slash")
    expect(body?.color).toBe(fire.accent)
    expect(body?.opacity).toBeLessThan(1)
  })

  it("draws straight parallel streaks and a jagged white bolt core", () => {
    const drawn = colourFx(marks, fire, ["streak", "bolt"], box)
    const streak = drawn.find((stroke) => stroke.name === "Streak")
    expect(streak).toBeDefined()
    expect(points(streak!.d).length).toBeGreaterThan(20)
    const core = drawn.find((stroke) => stroke.name === "Bolt core")
    expect(core?.color).toBe(white)
    const glow = drawn.find((stroke) => stroke.name === "Bolt glow")
    expect(glow?.color).toBe(fire.rim)
    expect(glow?.blur).toBeGreaterThan(0)
  })

  it("blooms a large eye and leaves a tiny one dark", () => {
    const iris = (size: number) =>
      `M10 10L${String(10 + size)} 10L${String(10 + size)} ${String(10 + size)}L10 ${String(10 + size)}Z`
    const large = colourFx([{ name: "Iris", d: iris(40) }], fire, ["eyes"], box)
    expect(large.map((stroke) => stroke.name)).toEqual(["Eye bloom", "Eye core"])
    expect(large[0]?.blur).toBeGreaterThan(0)
    expect(colourFx([{ name: "Iris", d: iris(8) }], fire, ["eyes"], box)).toEqual([])
  })

  it("repeats the same paths", () => {
    const once = colourFx(marks, fire, ["swoosh", "debris", "burst", "flash"], box)
    expect(colourFx(marks, fire, ["swoosh", "debris", "burst", "flash"], box)).toEqual(once)
    expect(once.every((stroke) => stroke.d.length <= 4000)).toBe(true)
    expect(once.some((stroke) => stroke.color === black)).toBe(true)
  })
})
