import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { floorPlan, guide, hitsOf } from "@airdesign/taste"
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import vm from "node:vm"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = {
  ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom),
  measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
}

const fenced = (name: string) => /```[a-z]*\n([\s\S]*?)\n```/.exec(guide(name, "deck")?.markdown ?? "")?.[1] ?? ""
const helper = () => fenced("plan").slice(0, fenced("plan").indexOf("\nconst F="))
const sofa = "{kind:'sofa',room:'Living',at:[7.1,2.88]"
const everyKind = (code: string) =>
  code.replace(
    /pieces:\[[\s\S]*?\],\nviews:/,
    `pieces:[${[
      "{kind:'diningTable',room:'Kitchen',at:[7.6,5.45],finish:'WD-02',shape:{form:'round'}}",
      "{kind:'chair',room:'Kitchen',at:[7.6,4.95],turn:180,finish:'WD-02'}",
      "{kind:'chair',room:'Kitchen',at:[7.6,5.95],finish:'WD-02'}",
      "{kind:'stool',room:'Kitchen',at:[9.3,5.4],finish:'WD-02'}",
      "{kind:'fridge',room:'Kitchen',at:[6.95,6.4],finish:'ST-01'}",
      "{kind:'armchair',room:'Living',at:[5,1.4],turn:-64,finish:'FB-01'}",
      "{kind:'sofa',room:'Living',at:[7.1,2.88],turn:180,finish:'FB-01'}",
      "{kind:'coffeeTable',room:'Living',at:[7.1,1.55],finish:'WD-02'}",
      "{kind:'floorLamp',room:'Living',at:[8.6,2.9],finish:'DK-01'}",
      "{kind:'plant',room:'Living',at:[9.3,.7],finish:'LF-01'}",
      "{kind:'pendant',room:'Living',at:[7.1,1.55],finish:'DK-01'}",
      "{kind:'bed',room:'Main bedroom',at:[1.95,1.35],finish:'FB-01'}",
    ].join(",")}],\nviews:`,
  )
const sizes = (
  JSON.parse(readFileSync(new URL("../../taste/src/families/figures/furniture.json", import.meta.url), "utf8")) as {
    sizes: Record<string, number[]>
  }
).sizes
const moved = (code: string) => code.replace(sofa, "{kind:'sofa',room:'Living',at:[6,2.88]")

type Path = { d: string }
type Part = { name: string; at?: number[] }
type Views = {
  plan: (rooms: unknown, opts: unknown) => { paths: Path[] }
  planRooms: unknown
  figure: (view: unknown) => { parts: Part[] }
  items: { room: string; price: number; quantity: number }[]
  home: { pieces: { kind: string; room: string; at: [number, number] }[] }
  S: Record<string, [number, number]>
}

function views(code: string): Views {
  const context = {} as Views
  vm.createContext(Object.assign(context, { floorPlan }))
  vm.runInContext(
    `${helper()}\n${code.slice(0, code.indexOf("variables("))}\nthis.plan=plan;this.planRooms=planRooms;this.figure=figure;this.items=items;this.home=home;this.S=S;`,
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
    for (const from of ["air-mode", "studio"]) expect(guide(from, "deck")?.markdown, from).toContain("`home`")
    for (const query of [
      "concept deck for a whole apartment",
      "client presentation of a whole home",
      "apartment concept deck",
    ]) {
      const names = hitsOf(query, "deck", "guide")
        .slice(0, 3)
        .map((hit) => hit.unit.name)
      expect(names, query).toContain("home")
    }
    expect(
      hitsOf("a furnished floor plan of an apartment with room names and areas", "deck", "guide")[0]?.unit.name,
    ).toBe("plan")
  })

  it("draws each floor piece once on the plan and once in 3D, with its own kind, place and default size", () => {
    const code = everyKind(fenced("home"))
    expect(code).toContain("kind:'stool'")
    const each = views(code)
    const drawn = (each.planRooms as { furniture: { kind: string; at: number[] }[] }[]).flatMap(
      (room) => room.furniture,
    )
    const parts = each.figure({}).parts as (Part & { shape: { kind: string } })[]
    for (const piece of each.home.pieces) {
      const solid = parts.filter(
        (part) =>
          part.shape.kind === piece.kind &&
          part.at?.[0] === Math.round(piece.at[0] * 100) &&
          part.at?.[1] === Math.round(-piece.at[1] * 100),
      )
      expect(solid, piece.kind).toHaveLength(1)
      const flat = drawn.filter((symbol) => symbol.at[0] === piece.at[0] && symbol.at[1] === piece.at[1])
      const kinds = flat.map((symbol) => symbol.kind)
      if (piece.kind === "pendant") expect(kinds).not.toContain("pendant")
      else expect(kinds, piece.kind).toEqual([piece.kind])
    }
    for (const [kind, size] of Object.entries(each.S)) expect(size, kind).toEqual(sizes[kind]!.slice(0, 2))
    const drawnAs = (kind: string) =>
      (
        floorPlan({
          rooms: [
            {
              name: "Dining",
              outline: [
                [0, 0],
                [0, 3],
                [3, 3],
                [3, 0],
              ],
              furniture: [{ kind, at: [1.5, 1.5], size: [1.1, 1.1] }],
            },
          ],
        }) as unknown as { paths: { d: string }[] }
      ).paths
    expect(drawnAs("diningTable")).toEqual(drawnAs("table"))
    expect(drawnAs("diningTable")).not.toEqual(drawnAs("dining"))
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
      const off = await run(`${helper()}\n${fenced("home").replace("area:70", "area:90")}`, "home-off")
      expect(JSON.stringify(off.fields)).toContain("The plan covers 70 m² and the brief asks for 90 m²")
      const over = await run(fenced("home").replace("limit:600", "limit:300"), "over")
      expect(JSON.stringify(over.fields)).toContain("Over limit by 150.7")
      const made = await run(fenced("home"), "home-made")
      expect(made.ok, JSON.stringify(made.fields).slice(0, 1200)).toBe(true)
      expect(made.fields.problems, JSON.stringify(made.fields.problems)).toEqual([])
      const { footprint, items, next } = made.fields.result as {
        footprint: number
        next: string[]
        items: { room: string; price: number; quantity: number }[]
      }
      expect(footprint).toBe(70)
      expect(next).toHaveLength(3)
      expect(items.reduce((sum, item) => sum + item.price * item.quantity, 0)).toBeCloseTo(600)
      const living = items.filter((item) => item.room === "Living")
      expect(living.reduce((sum, item) => sum + item.price * item.quantity, 0)).toBeCloseTo(107.7)
      const first = await run('get({target:get().slides.at(-6)}).nodes.find(n=>n.kind==="picture").box', "home-first")
      expect(first.ok).toBe(true)
      const picture = first.fields.result as { w: number; h: number }
      expect(picture.w * picture.h).toBeGreaterThan(1920 * 1080 * 0.75)
      const keys = await run(
        "get().slides.slice(-6,-1).map(target=>get({target}).nodes.filter(n=>n.kind==='path').length)",
        "keys",
      )
      expect((keys.fields.result as number[]).every((count) => count > 0)).toBe(true)
      const plan = await run("get({target:get().slides.at(-5)}).nodes.map(n=>n.text).filter(Boolean)", "home-plan")
      expect(JSON.stringify(plan.fields.result)).toContain("Main bedroom")
      const read = await run("get({target:get().slides.at(-1)})", "home-read")
      expect(JSON.stringify(read.fields.result)).toContain("product-list")
      const budget = await run("get({target:get().slides.at(-1)}).nodes.map(n=>n.text).filter(Boolean)", "budget")
      expect(budget.fields.result).toEqual(
        expect.arrayContaining(["**Design fee**", "**Works**", "**Reserve**", "**600.0**"]),
      )
      const bedroom = await run(next[1]!, "bedroom")
      expect(bedroom.ok, JSON.stringify(bedroom.fields).slice(0, 600)).toBe(true)
      expect(bedroom.fields.problems).toEqual([])
      const props = await run(
        `const p=get({target:${JSON.stringify(bedroom.fields.result)}}).origin.props;
        ({eye:p.camera.eye,room:p.parts[0].shape.show,pieces:p.parts.map(n=>n.name)})`,
        "check-bedroom",
      )
      expect(props.fields.result).toMatchObject({
        eye: expect.arrayContaining([122]),
        room: ["Main bedroom"],
        pieces: expect.arrayContaining(["Linen bed", "Walnut wardrobe"]),
      })
    },
  )
})
