import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide, hitsOf } from "@airdesign/taste"
import { describe, expect, it } from "vitest"
import vm from "node:vm"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = {
  ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom),
  screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "QUFB"])),
}

const queries = [
  "floor plan",
  "furnished plan",
  "apartment plan",
  "room layout",
  "home layout",
  "interior plan",
  "furniture layout",
  "house plan",
  "residential floor plan",
  "furnished room layout",
]

function areaOf(poly: readonly (readonly number[])[]) {
  let sum = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!
    const b = poly[(i + 1) % poly.length]!
    sum += a[0]! * b[1]! - b[0]! * a[1]!
  }
  return Math.round((Math.abs(sum) / 2) * 100) / 100
}

type Swing = {
  readonly room: string
  readonly into: boolean
  readonly asked: boolean
  readonly hx: number
  readonly hy: number
  readonly cang: number
  readonly sweep: number
  readonly width: number
  readonly pts: readonly (readonly number[])[]
}

function covers(point: readonly number[], swing: Swing) {
  if (Math.hypot(point[0]! - swing.hx, point[1]! - swing.hy) > swing.width + 0.04) return false
  let angle = Math.atan2(point[1]! - swing.hy, point[0]! - swing.hx) - swing.cang
  if (swing.sweep >= 0) {
    while (angle < -0.02) angle += Math.PI * 2
    return angle <= swing.sweep + 0.05
  }
  while (angle > 0.02) angle -= Math.PI * 2
  return angle >= swing.sweep - 0.05
}

function page() {
  const found = guide("plan")
  const script = /```[a-z]*\n([\s\S]*?)```/.exec(found?.markdown ?? "")?.[1]?.trimEnd()
  if (script === undefined) throw new Error("plan guide has no script")
  const at = script.indexOf("const M=")
  const context: {
    plan?: (
      rooms: readonly unknown[],
      opts?: unknown,
    ) => { areas: Record<string, number>; swings: Swing[]; footprint: { area: number } }
    rooms?: { name: string; outline: number[][] }[]
  } = {}
  vm.createContext(context)
  vm.runInContext(`${script.slice(0, at)}\nthis.plan=plan;this.rooms=rooms;`, context)
  return { script, context }
}

describe("the furnished plan guide", () => {
  it("is the page find offers for a floor plan", () => {
    expect(guide("air-mode")?.markdown).toContain("`plan`")
    for (const query of queries) {
      const names = hitsOf(query, "guide")
        .slice(0, 3)
        .map((hit) => hit.unit.name)
      expect(names, query).toContain("plan")
    }
  })

  it("draws the sample from outline areas, with swings that stay apart", { timeout: scriptLimits.ms }, async () => {
    const { script, context } = page()
    const plan = context.plan!
    const rooms = context.rooms!
    const honest = Object.fromEntries(rooms.map((room) => [room.name, areaOf(room.outline)]))
    const session = { agent: "plan-guide", mint: () => "plan-guide" }
    const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
    expect(created.ok, JSON.stringify(created.fields).slice(0, 400)).toBe(true)
    const made = await callTool(
      "airdesign_execute",
      { deck: created.fields.deck, script },
      { agent: "plan-guide", mint: () => "plan-slide" },
      host,
    )
    expect(made.ok, JSON.stringify(made.fields).slice(0, 1200)).toBe(true)
    expect(made.fields.problems, JSON.stringify(made.fields.problems)).toEqual([])
    const result = made.fields.result as {
      areas: Record<string, number>
      swings: Swing[]
      footprint: { w: number; h: number; area: number }
    }
    expect(result.areas).toEqual(honest)
    expect(result.footprint).toEqual({ w: 10, h: 7, area: 70 })
    expect(Object.values(honest).reduce((sum, area) => sum + area, 0)).toBeLessThan(70)
    expect(result.swings.find((swing) => swing.room === "Bathroom")).toMatchObject({ into: false, asked: true })
    for (const swing of result.swings) {
      for (const other of result.swings) {
        if (other === swing) continue
        for (const point of swing.pts.slice(3)) expect(covers(point, other), swing.room).toBe(false)
      }
    }
    const collision = plan(
      [
        {
          name: "A",
          outline: [
            [0, 0],
            [0, 3],
            [4, 3],
            [4, 0],
          ],
          doors: [{ wall: 2, at: 1, width: 0.8, hinge: "start", into: false }],
        },
        {
          name: "B",
          outline: [
            [4.1, 0],
            [4.1, 3],
            [8, 3],
            [8, 0],
          ],
          doors: [{ wall: 0, at: 1, width: 0.8, hinge: "start", into: true }],
        },
      ],
      {},
    )
    expect(collision.swings.some((swing) => swing.into !== swing.asked)).toBe(true)
    expect(() =>
      plan(
        [
          {
            name: "Z",
            outline: [
              [0, 0],
              [1, 0],
            ],
          },
        ],
        {},
      ),
    ).toThrow(/outline/)
    expect(() =>
      plan(
        [
          {
            name: "Z",
            outline: [
              [0, 0],
              [0, 2],
              [2, 2],
              [2, 0],
            ],
            doors: [{ wall: 0, at: 1.5, width: 1, hinge: "start" }],
          },
        ],
        {},
      ),
    ).toThrow(/door\.at/)
  })
})
