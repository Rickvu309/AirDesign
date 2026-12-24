import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { floorPlan, guide, hitsOf } from "@airdesign/taste"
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
  const found = guide("plan", "deck")
  const script = /```[a-z]*\n([\s\S]*?)```/.exec(found?.markdown ?? "")?.[1]?.trimEnd()
  if (script === undefined) throw new Error("plan guide has no script")
  const at = script.indexOf("const M=")
  const context: {
    plan?: (
      rooms: readonly unknown[],
      opts?: unknown,
    ) => {
      areas: Record<string, number>
      swings: Swing[]
      footprint: { area: number }
      total: number
      paths: { d: string; fill?: string; strokeWidth?: number }[]
      locator: { paths: { d: string; fill?: string; strokeWidth?: number }[]; viewBox: number[] }
      keys: { code: string; x: number; y: number }[]
      labels: { text: string }[]
    }
    rooms?: { name: string; outline: number[][] }[]
  } = {}
  vm.createContext(
    Object.assign(context, {
      floorPlan: (fields: Parameters<typeof floorPlan>[0]) => {
        const result = floorPlan(fields)
        if ("note" in result) throw new Error(result.note)
        return result
      },
    }),
  )
  vm.runInContext(`${script.slice(0, at)}\nthis.plan=plan;this.rooms=rooms;`, context)
  return { script, context }
}

describe("the furnished plan guide", () => {
  it("is the page find offers for a floor plan", () => {
    expect(guide("air-mode", "deck")?.markdown).toContain("`plan`")
    for (const query of queries) {
      const names = hitsOf(query, "deck", "guide")
        .slice(0, 3)
        .map((hit) => hit.unit.name)
      expect(names, query).toContain("plan")
    }
  })

  it("opens the garage without a swing and shows the parked car", () => {
    const { plan } = page().context
    const garage = {
      name: "Garage",
      outline: [
        [0, 0],
        [0, 6],
        [6, 6],
        [6, 0],
      ],
      doors: [{ kind: "garage", wall: 1, at: 0.5, width: 5 }],
    }
    const empty = plan!([garage])
    expect(empty.swings).toEqual([])
    const parked = plan!([{ ...garage, furniture: [{ kind: "car", at: [1.5, 3], size: [1.8, 4.6] }] }])
    expect(parked.locator.paths.length).toBeGreaterThan(empty.locator.paths.length)
    expect(parked.footprint).toEqual(empty.footprint)
  })

  it("keeps a threshold at the front door and a continuous sill on the facade", () => {
    const { plan } = page().context
    const entry = plan!([
      {
        name: "Entry",
        outline: [
          [0, 0],
          [0, 4],
          [6, 4],
          [6, 0],
        ],
        doors: [{ kind: "front", wall: 1, at: 1, width: 1 }],
        windows: [{ wall: 3, at: 1, width: 4 }],
      },
    ])
    expect(entry.swings).toMatchObject([{ hx: 1, hy: 4, into: true }])
    expect(entry.locator.paths).toContainEqual(expect.objectContaining({ d: "M1 4L2 4L2 4.2L1 4.2Z" }))
    expect(entry.locator.paths).toContainEqual(expect.objectContaining({ d: "M5 -0.1L1 -0.1" }))
  })

  it("turns the ascent arrow with the stair and dashes treads beyond the cut", () => {
    const { plan } = page().context
    const flight = (kind: string, size: number[], turn: number) =>
      plan!([
        {
          name: "Hall",
          outline: [
            [0, 0],
            [0, 6],
            [6, 6],
            [6, 0],
          ],
          furniture: [{ kind, at: [3, 3], size, turn }],
        },
      ]).locator.paths
    const straight = flight("stair", [1, 4], 90)
    const bent = flight("stairL", [3, 3], 0)
    for (const paths of [straight, bent]) {
      expect(paths).toContainEqual(expect.objectContaining({ dash: "dash" }))
      expect(paths.filter((p) => p.strokeWidth === 0.025)).toHaveLength(2)
    }
    expect(straight).toContainEqual(expect.objectContaining({ d: "M1.12 3L4.8 3" }))
    expect(bent).toContainEqual(expect.objectContaining({ d: "M2 4.38L2 2L4.3 2" }))
    expect(() => flight("stairL", [1, 4], 0)).toThrow(/size.*landing/)
  })

  it("checks the outer lot separately from the clear floor and dimensions every room", () => {
    const { plan, rooms } = page().context
    const inside = plan!(rooms!, { lot: [9.95, 8], clearArea: 70 })
    expect(inside.keys[0]).toMatchObject({ size: "5.90 × 3.20 m" })
    expect(() => plan!(rooms!, { lot: [9.75, 7.8] })).toThrow(/lot.*9.95.*8.*outline/)
    expect(() => plan!(rooms!, { clearArea: 79.6 })).toThrow(/clearArea.*70.*wall/)
  })

  it("keeps windows off a party wall and every shared part of a wall", () => {
    const { plan } = page().context
    const room = {
      name: "Hall",
      outline: [
        [0, 0],
        [0, 5],
        [4, 5],
        [4, 0],
      ],
      doors: [{ kind: "front", wall: 0, at: 0.5, width: 1 }],
    }
    const side = {
      name: "Side",
      outline: [
        [4.1, 0],
        [4.1, 2],
        [6, 2],
        [6, 0],
      ],
    }
    const windowAt = (wall: number, at: number) => ({ ...room, windows: [{ wall, at, width: 1 }] })
    expect(() => plan!([windowAt(2, 2.5), side])).toThrow(/windows.*outside/)
    expect(() => plan!([windowAt(2, 0.5), side])).not.toThrow()
    expect(() => plan!([windowAt(1, 1)], { street: "left", party: ["top", "bottom"] })).toThrow(/windows.*party/)
  })

  it("marks both street entrances and refuses missing or misplaced doors", () => {
    const { plan } = page().context
    const options = { street: "bottom" }
    const room = {
      name: "Bay",
      outline: [
        [0, 0],
        [0, 6],
        [6, 6],
        [6, 0],
      ],
      furniture: [{ kind: "car", at: [2, 3], size: [1.8, 4.6] }],
    }
    const front = { kind: "front", wall: 1, at: 4, width: 1 },
      garage = { kind: "garage", wall: 1, at: 0.2, width: 3.2 }
    expect(() => plan!([room], options)).toThrow(/doors.*front/)
    expect(() => plan!([{ ...room, doors: [front] }], options)).toThrow(/doors.*garage/)
    expect(() => plan!([{ ...room, doors: [front, { ...garage, wall: 0 }] }], options)).toThrow(
      /garage.*street.*bottom/,
    )
    const drawn = plan!([{ ...room, doors: [front, garage] }], options)
    expect(drawn.labels.map((l) => l.text)).toEqual(expect.arrayContaining(["Front entry", "Overhead door 3.20 m"]))
  })

  it("keeps the room number clear of the inside corner of an L-shaped hall", () => {
    const { plan } = page().context
    const hall = {
      name: "Hall",
      outline: [
        [0, 0],
        [0, 4],
        [1.1, 4],
        [1.1, 1.1],
        [5, 1.1],
        [5, 0],
      ],
    }
    const key = plan!([hall]).keys[0]!
    expect(Math.min(key.x, key.y)).toBeGreaterThan(0.25)
    expect(Math.min(key.x, key.y)).toBeLessThan(0.85)
  })

  it("dimensions one room by its clear inside, the size a brief gives", () => {
    const { plan, rooms } = page().context
    const room = {
      name: "Guest bedroom",
      outline: [
        [0, 0],
        [0, 3.2],
        [3, 3.2],
        [3, 0],
      ],
    }
    const drawn = plan!([room])
    expect(drawn.labels.map(({ text }) => text).slice(0, 2)).toEqual(["3.00 m", "3.20 m"])
    expect(drawn.total).toBe(9.6)
    expect(
      plan!(rooms!)
        .labels.map(({ text }) => text)
        .slice(0, 2),
    ).toEqual(["9.95 m", "8.00 m"])
  })

  it("marks the view in plan coordinates without renumbering the rooms", () => {
    const { plan, rooms } = page().context
    const plain = plan!(rooms!)
    const view = plan!(rooms!, { camera: [4, 1, 90] })
    expect(view.keys).toEqual(plain.keys)
    expect(view.keys.map(({ code }) => code)).toEqual(["01", "02", "03", "04", "05", "06"])
    const fan = view.paths.find(({ fill }) => fill === "accent1+65")
    expect(fan?.d).toBe("M4 1L4.4 1.8L3.6 1.8Z")
    expect(plain.paths).not.toContainEqual(fan)
    expect(view.locator.paths).toContainEqual(fan)
    expect(view.locator.viewBox).toEqual([0, 0, 9.95, 8])
    expect(view.locator.paths.length).toBeLessThan(view.paths.length)
    expect(() => plan!(rooms!, { camera: [4, 1] })).toThrow(/camera.*turn/)
  })

  it.each([
    ["terrace", 12.5, 6.2],
    ["garage", 14.5, 10.5],
  ] as const)("fits the %s to the requested outside dimensions", async (layout, w, h) => {
    const session = { agent: layout, mint: () => layout }
    const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
    const script = page()
      .script.replace("layout='apartment'", "layout='" + layout + "'")
      .replace(/const lot=.*?, \[L,D\]/, "const lot=" + JSON.stringify([w, h]) + ", [L,D]")
    const made = await callTool("airdesign_execute", { deck: created.fields.deck, script }, session, host)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 500)).toBe(true)
    expect(made.fields.problems).toEqual([])
    expect(made.fields.result).toMatchObject({ footprint: { w, h, area: w * h } })
  })

  it("draws the sample from outline areas, with swings that stay apart", { timeout: scriptLimits.ms }, async () => {
    const { script, context } = page()
    const plan = context.plan!
    const rooms = context.rooms!
    const honest = Object.fromEntries(rooms.map((room) => [room.name, areaOf(room.outline)]))
    expect(plan(rooms).total).toBe(70)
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
    const labels = await callTool(
      "airdesign_execute",
      {
        deck: created.fields.deck,
        script: "get({target:get().slides.at(-1)}).nodes.filter(n=>n.kind==='text'&&n.box.x<1200).map(n=>n.text)",
      },
      session,
      host,
    )
    expect(labels.fields.result).toEqual(expect.arrayContaining(["Living", "Main", "Guest bedroom", "Entry hall"]))
    expect(result.footprint).toEqual({ w: 9.95, h: 8, area: 79.6 })
    expect(Object.values(honest).reduce((sum, area) => sum + area, 0)).toBeCloseTo(70)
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
    ).toThrow(/doors\[0\]\.at.*width/)
  })
})
