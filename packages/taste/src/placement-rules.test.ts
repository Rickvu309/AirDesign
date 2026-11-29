import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { placementRules, startRules, style } from "./index.js"

let minted = 0
const mint = () => doom.nodeId(`p:${String((minted += 1))}`)

function deckIn(name: string) {
  const grown = doom.doomFromTree({ theme: style(name)!.theme, slides: [{ children: [] }] })
  return { deck: grown.doom, slide: grown.slides[0]! }
}

function added(name: string, intent: Record<string, unknown>) {
  const { deck, slide } = deckIn(name)
  const change = { op: "insert", parent: slide, ...intent } as doom.Intent
  const done = doom.intentWrites(deck, [change], { mint, placement: placementRules, starts: startRules })
  if ("refused" in done) throw new Error(JSON.stringify(done))
  return { doom: done.after, made: doom.childrenOf(done.after, slide).at(-1)! }
}

function startedIn(name: string, start: doom.SlideStart) {
  const { deck, slide } = deckIn(name)
  const writes = doom.slideStartWrites(deck, slide, mint, start, placementRules, startRules)
  const next = doom.applyEdit(deck, { once: start, author: { kind: "person", id: "test" }, writes, rev: doom.rev(1) })
  if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
  return doom.childrenOf(next, slide)
}

describe("Doom's defaults in a deck are the deck's variables", () => {
  it.each([
    ["consulting", 4],
    ["editorial", 0],
    ["midnight", 20],
    ["neutral", 16],
    ["technical", 8],
  ])("rounds a card inserted in a %s deck to the style's card corner, %i", (name, corner) => {
    const { made } = added(name, { kind: "shape", box: { x: 120, y: 280, w: 400, h: 200 }, fill: "background2" })
    expect(doom.propOf(made, "radius")).toBe(corner)
  })

  it.each(["title", "text", "grid"] as const)("starts a %s slide at the side margin, 120 in", (start) => {
    const [title, content] = startedIn("neutral", start)
    expect(doom.propOf(title!, "box")).toMatchObject({ x: 120, w: 1680 })
    expect(doom.propOf(content!, "box")?.x).toBe(120)
  })

  it("puts the group gap, 24, between a title and what follows it", () => {
    const [title, subtitle] = startedIn("neutral", "title")
    const above = doom.propOf(title!, "box")!
    expect(doom.propOf(subtitle!, "box")!.y - (above.y + above.h)).toBe(24)
    const [heading, body] = startedIn("neutral", "text")
    const top = doom.propOf(heading!, "box")!
    expect(doom.propOf(body!, "box")!.y).toBeGreaterThanOrEqual(top.y + top.h + 24)
    const { made } = added("neutral", { kind: "frame", layout: "row" })
    expect(doom.propOf(made, "layout")).toMatchObject({ gap: 24 })
  })

  it.each([
    ["consulting", { var: "text", tint: 0.85 }],
    ["editorial", { var: "text", tint: 0.8 }],
    ["midnight", { var: "background2", tint: 0.12 }],
  ])("rules a table's rows in a %s deck as a hairline in the style's rule colour", (name, color) => {
    const rows = [
      ["", "Q3"],
      ["North", "4"],
      ["South", "5"],
    ]
    const { doom: after, made } = added(name, { kind: "frame", rows })
    const rules = doom.childrenOf(after, made.id).filter((cell) => doom.propOf(cell, "name") === "Rule")
    expect(rules.map((rule) => [doom.propOf(rule, "stroke")!.sides, doom.propOf(rule, "strokes")])).toEqual([
      [{ b: 2 }, [{ kind: "solid", color: { var: "text" } }]],
      [{ b: 1 }, [{ kind: "solid", color }]],
    ])
  })
})

describe("a table's cell gap", () => {
  const rows = [
    ["Metric", "Q3", "Q4"],
    ...Array.from({ length: 8 }, (_, at) => [`Region ${String(at + 1)}`, "4.2", "5.1"]),
  ]
  const lands = (rules: doom.PlacementRules, h: number) => {
    const { deck, slide } = deckIn("consulting")
    const change = {
      op: "insert",
      parent: slide,
      kind: "frame",
      rows,
      box: { x: 120, y: 280, w: 1680, h },
    } as doom.Intent
    return !("refused" in doom.intentWrites(deck, [change], { mint, placement: rules, starts: startRules }))
  }
  const shortest = (rules: doom.PlacementRules) => {
    let [low, high] = [100, 1000]
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      if (lands(rules, mid)) high = mid
      else low = mid + 1
    }
    return low
  }

  it("lands every table in a box no taller than the gap of 29 before variables needed", () => {
    const before: doom.PlacementRules = {
      ...placementRules,
      defaults: (theme, size) => ({ ...placementRules.defaults(theme, size), cellGap: 29 }),
    }
    expect(shortest(placementRules)).toBeLessThanOrEqual(shortest(before))
  })
})
