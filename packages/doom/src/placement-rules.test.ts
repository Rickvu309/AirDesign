import { describe, expect, it } from "vitest"
import type { Intent } from "./intent-read.js"
import { compileIntent } from "./intent-compile.js"
import { contentAreaOf } from "./intent-place.js"
import { agentDeck, apply, minter, started } from "./testing/agent-fixtures.js"
import { childrenOf, propOf } from "./doom-walk.js"
import { doomFromTree } from "./doom-tree.js"
import type { Doom } from "./doom.js"
import type { Defaults, PlacementRules } from "./placement-rules.js"
import { ids } from "./sample-deck.js"
import { defaults, placement } from "./testing/placement-rules.js"
import { starts } from "./testing/start-rules.js"
import { testTheme } from "./testing/theme.js"

const slide = ids.slide
const add = (value: Record<string, unknown>) => ({ op: "insert", parent: slide, ...value }) as Intent
const given = (changed: Partial<Defaults>): PlacementRules => ({
  ...placement,
  defaults: () => ({ ...defaults, ...changed }),
})

function built(rules: PlacementRules, change: Intent, deck = agentDeck()): Doom {
  const writes = compileIntent(deck, change, minter(), rules, starts)
  if ("refused" in writes) throw new Error(`refused ${JSON.stringify(writes)}`)
  return apply(deck, writes)
}
const made = (doom: Doom, parent = slide) => childrenOf(doom, parent).at(-1)!

describe("placement follows the defaults of the deck it edits", () => {
  it("pads a grid's cells by the defaults' cell gap", () => {
    const cellPadding = (rules: PlacementRules) => {
      const doom = built(
        rules,
        add({
          kind: "frame",
          rows: [
            ["Region", "Q3"],
            ["North", "4"],
          ],
        }),
      )
      const cells = childrenOf(doom, made(doom).id).filter((cell) => propOf(cell, "text") !== undefined)
      return propOf(cells[0]!, "text")!.padding
    }
    expect(cellPadding(placement)?.b).toBe(16)
    expect(cellPadding(given({ cellGap: 40 }))?.b).toBe(20)
  })

  it("reads a total row by the rules' pattern and draws its rules at the defaults' weights and inks", () => {
    const rows = [
      ["", "Q3"],
      ["North", "4"],
      ["South", "5"],
      ["Sum", "9"],
    ]
    const rules = (doom: Doom) =>
      childrenOf(doom, made(doom).id)
        .filter((cell) => propOf(cell, "name") === "Rule")
        .map((rule) => ({
          row: propOf(rule, "cell")!.row,
          sides: propOf(rule, "stroke")!.sides,
          ink: propOf(rule, "strokes")![0],
        }))
    const header = { kind: "solid", color: { var: "text" } }
    const row = { kind: "solid", color: { var: "text", tint: 0.85 } }
    expect(rules(built(placement, add({ kind: "frame", rows })))).toEqual([
      { row: 0, sides: { b: 2 }, ink: header },
      { row: 1, sides: { b: 1 }, ink: row },
      { row: 2, sides: { b: 1 }, ink: row },
    ])
    const summed: PlacementRules = {
      ...given({ headerRule: { ...defaults.headerRule, weight: 3 } }),
      table: { ...placement.table, totalRow: /^sum\b/iu },
    }
    expect(rules(built(summed, add({ kind: "frame", rows })))).toEqual([
      { row: 0, sides: { b: 3 }, ink: header },
      { row: 1, sides: { b: 1 }, ink: row },
      { row: 3, sides: { t: 3 }, ink: header },
    ])
  })

  it("sizes an icon, floors its stroke and weighs a line by the defaults", () => {
    const rules: PlacementRules = { ...given({ iconSide: 60, lineWeight: 5 }), iconStrokeDivisor: 6 }
    const icon = made(built(rules, add({ kind: "icon", icon: "star" })))
    expect([propOf(icon, "box")!.w, propOf(icon, "stroke")!.weight]).toEqual([60, 10])
    const line = made(built(rules, add({ kind: "line", box: { x: 0, y: 0, w: 100, h: 0 } })))
    expect(propOf(line, "stroke")!.weight).toBe(5)
    const small = add({ kind: "icon", icon: "star", box: { x: 0, y: 0, w: 12, h: 12 } })
    expect(propOf(made(built(placement, small)), "stroke")!.weight).toBe(2)
    expect(propOf(made(built(given({ strokeWeight: 3 }), small)), "stroke")!.weight).toBe(3)
  })

  it("keeps a slide's content inside the defaults' side margin", () => {
    const deck = agentDeck()
    expect(contentAreaOf(deck, slide, placement)).toMatchObject({ x: 120, w: 1680 })
    expect(contentAreaOf(deck, slide, given({ margin: 240 }))).toMatchObject({ x: 240, w: 1440 })
  })

  it("rounds a new shape's corners by the defaults' card radius unless the change gives one", () => {
    const card = add({ kind: "shape", box: { x: 0, y: 0, w: 200, h: 100 } })
    expect(propOf(made(built(placement, card)), "radius")).toBe(16)
    expect(propOf(made(built(given({ cardRadius: 4 }), card)), "radius")).toBe(4)
    expect(propOf(made(built(placement, { ...card, radius: 0 } as Intent)), "radius")).toBe(0)
  })

  it("gives an inner shadow written without an opacity the defaults' shadow opacity", () => {
    const shadow = { color: "text", x: 0, y: 2, blur: 8, spread: 0 }
    const card = add({ kind: "shape", box: { x: 0, y: 0, w: 200, h: 100 }, innerShadow: shadow })
    expect(propOf(made(built(placement, card)), "effects")).toEqual([
      { kind: "innerShadow", color: { var: "text" }, x: 0, y: 2, blur: 8, spread: 0, opacity: 0.3 },
    ])
    const held = add({ kind: "shape", box: { x: 0, y: 0, w: 200, h: 100 }, innerShadow: { ...shadow, opacity: 0.6 } })
    expect(propOf(made(built(given({ shadowOpacity: 0.2 }), held)), "effects")).toMatchObject([{ opacity: 0.6 }])
  })

  it("asks for the defaults of the deck's own theme and size", () => {
    const wide = { w: 1920, h: 1080 }
    const square = { w: 1080, h: 1080 }
    const asked: unknown[] = []
    const rules: PlacementRules = {
      ...placement,
      defaults: (theme, size) => {
        asked.push({ theme, size })
        return { ...defaults, cardRadius: size.w === square.w ? 0 : 20 }
      },
    }
    const card = (parent: typeof slide) =>
      ({ op: "insert", parent, kind: "shape", box: { x: 0, y: 0, w: 200, h: 100 } }) as Intent
    const grown = doomFromTree({ theme: testTheme, size: square, slides: [{ children: [] }] })
    const on = grown.slides[0]!
    expect(propOf(made(built(rules, card(on), started(grown.doom)), on), "radius")).toBe(0)
    expect(propOf(made(built(rules, card(slide))), "radius")).toBe(20)
    expect(asked).toContainEqual({ theme: testTheme, size: square })
    expect(asked).toContainEqual(expect.objectContaining({ size: wide }))
  })
})
