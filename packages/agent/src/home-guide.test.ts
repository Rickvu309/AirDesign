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
  measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
}

const fenced = (name: string) => /```[a-z]*\n([\s\S]*?)\n```/.exec(guide(name)?.markdown ?? "")?.[1] ?? ""
const helper = () => fenced("plan").slice(0, fenced("plan").indexOf("\nconst F="))
const sofa = "{kind:'sofa',room:'Living',at:[7.1,2.88]"
const moved = (code: string) => code.replace(sofa, "{kind:'sofa',room:'Living',at:[6,2.88]")

type Path = { d: string }
type Part = { name: string; at?: number[] }
type Views = {
  plan: (rooms: unknown, opts: unknown) => { paths: Path[] }
  planRooms: unknown
  figure: (view: unknown) => { parts: Part[] }
  items: { room: string; price: number; quantity: number }[]
}

function views(code: string): Views {
  const context = {} as Views
  vm.createContext(Object.assign(context, { floorPlan }))
  vm.runInContext(
    `${helper()}\n${code.slice(0, code.indexOf("variables("))}\nthis.plan=plan;this.planRooms=planRooms;this.figure=figure;this.items=items;`,
    context,
  )
  return context
}

const points = (d: string) =>
  [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((found) => [Number(found[1]), Number(found[2])] as const)
const inside = (path: Path, [x, y]: readonly [number, number], reach: number) => {
  const all = points(path.d)
  return all.length > 0 && all.every(([px, py]) => Math.abs(px - x) <= reach && Math.abs(py - y) <= reach)
}
const only = (from: Path[], other: Path[]) => from.filter((path) => !other.some((each) => each.d === path.d))

describe("the home page", () => {
  it("is where air-mode and the studio index send a whole home", () => {
    for (const from of ["air-mode", "studio"]) expect(guide(from)?.markdown, from).toContain("`home`")
    for (const query of [
      "concept deck for a whole apartment",
      "client presentation of a whole home",
      "apartment concept deck",
    ]) {
      const names = hitsOf(query, "guide")
        .slice(0, 3)
        .map((hit) => hit.unit.name)
      expect(names, query).toContain("home")
    }
    expect(hitsOf("a furnished floor plan of an apartment with room names and areas", "guide")[0]?.unit.name).toBe(
      "plan",
    )
  })

  it("moves one piece in the 3D room, the plan and nothing else", () => {
    const code = fenced("home")
    expect(code).toContain(sofa)
    const before = views(code)
    const after = views(moved(code))
    const at = (each: Views) => each.figure({}).parts.find((part) => part.name === "Linen sofa")?.at
    expect(at(before)).toEqual([710, -288, 0])
    expect(at(after)).toEqual([600, -288, 0])
    expect(after.figure({ room: "Living" }).parts.find((part) => part.name === "Linen sofa")?.at).toEqual([
      600, -288, 0,
    ])
    const drawn = (each: Views) => each.plan(each.planRooms, {}).paths
    const gone = only(drawn(before), drawn(after))
    const come = only(drawn(after), drawn(before))
    expect(gone.filter((path) => inside(path, [7.1, 2.88], 1.3)).length).toBeGreaterThan(2)
    expect(come.filter((path) => inside(path, [6, 2.88], 1.3)).length).toBeGreaterThan(2)
    expect(after.items).toEqual(before.items)
  })

  it(
    "opens inside the room, then shows the plan and budget from the same items",
    { timeout: scriptLimits.ms * 2 },
    async () => {
      const session = { agent: "home-guide", mint: () => "home-guide" }
      const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
      expect(created.ok, JSON.stringify(created.fields).slice(0, 400)).toBe(true)
      const run = (script: string, once: string) =>
        callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once }, host)
      const bare = await run(fenced("home"), "home-bare")
      expect(JSON.stringify(bare.fields)).toContain("Copy the plan helper from the plan page")
      const off = await run(`${helper()}\n${fenced("home").replace("area:70", "area:90")}`, "home-off")
      expect(JSON.stringify(off.fields)).toContain("The plan covers 70 m² and the brief asks for 90 m²")
      const made = await run(`${helper()}\n${fenced("home")}`, "home-made")
      expect(made.ok, JSON.stringify(made.fields).slice(0, 1200)).toBe(true)
      expect(made.fields.problems, JSON.stringify(made.fields.problems)).toEqual([])
      const { footprint, items } = made.fields.result as {
        footprint: number
        items: { room: string; price: number; quantity: number }[]
      }
      expect(footprint).toBe(70)
      const living = items.filter((item) => item.room === "Living")
      expect(living.reduce((sum, item) => sum + item.price * item.quantity, 0)).toBeCloseTo(107.7)
      const first = await run('get({target:get().slides.at(-3)}).nodes.find(n=>n.kind==="picture").box', "home-first")
      expect(first.ok).toBe(true)
      const picture = first.fields.result as { w: number; h: number }
      expect(picture.w * picture.h).toBeGreaterThan(1920 * 1080 * 0.75)
      const plan = await run("get({target:get().slides.at(-2)}).nodes.map(n=>n.text).filter(Boolean)", "home-plan")
      expect(JSON.stringify(plan.fields.result)).toContain("Main bedroom")
      const read = await run("get({target:get().slides.at(-1)})", "home-read")
      expect(JSON.stringify(read.fields.result)).toContain("product-list")
    },
  )
})
