import { describe, expect, it } from "vitest"
import type { Intent } from "../intents/index.js"
import { compileIntent } from "../intents/index.js"
import { contentAreaOf } from "../intents/index.js"
import { agentDeck, apply, minter, started } from "../testing/agent-fixtures.js"
import { childrenOf, propOf } from "../model/index.js"
import { doomFromTree } from "../history/index.js"
import type { Doom } from "../model/index.js"
import type { Defaults, PlacementRules } from "../intents/index.js"
import { ids } from "../testing/sample-deck.js"
import { defaults, placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import { testTheme } from "../testing/theme.js"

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

  it("keeps a slide's content inside the defaults' side margin and body region", () => {
    const deck = agentDeck()
    expect(contentAreaOf(deck, slide, placement)).toMatchObject({ x: 120, w: 1680 })
    expect(contentAreaOf(deck, slide, given({ margin: 240 }))).toMatchObject({ x: 240, w: 1440 })
    const empty = doomFromTree({ theme: testTheme, slides: [{ children: [] }] })
    const on = empty.slides[0]!
    expect(contentAreaOf(empty.doom, on, given({ body: { y: 300, h: 500 } }))).toEqual({
      x: 120,
      y: 300,
      w: 1680,
      h: 500,
    })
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
    expect(asked).toContainEqual({ theme: testTheme, size: { ...square, product: "deck" } })
    expect(asked).toContainEqual(expect.objectContaining({ size: { ...wide, product: "deck" } }))
  })
})
