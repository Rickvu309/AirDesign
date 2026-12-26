import { products } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { needs } from "../variables/index.js"
import { jobEvidence, slideJobDescriptions } from "../families/kit/index.js"
import { blockDefinitions } from "./block-names.js"
import { offeredBlocks } from "./offered-blocks.js"
import findExamples from "./find-examples.json" with { type: "json" }
import findPurposes from "./find-purposes.json" with { type: "json" }
import findWords from "./find-words.json" with { type: "json" }
import { examplesOf, findIndex, findScored, purposes, queryLength, shownOf, weakOf, wordsOf } from "./find.js"

describe("find's index", () => {
  it("gives every unit a line on what it is for and words beyond its name", () => {
    const bare = findIndex("deck")
      .units.filter(({ unit, weights }) => {
        const named = new Set(wordsOf(unit.name))
        return unit.for.trim() === "" || [...weights.keys()].every((word) => named.has(word))
      })
      .map(({ unit }) => `${unit.kind} ${unit.name}`)
    expect(bare).toEqual([])
  })

  it("fits every unit alone in a find answer", () => {
    const large = findIndex("deck")
      .units.filter(({ unit }) => Buffer.byteLength(JSON.stringify(unit)) > 4_000)
      .map(({ unit }) => unit.name)
    expect(large).toEqual([])
  })

  it("keeps each synonym one word, pointing at words the catalog holds", () => {
    const { rarity } = findIndex("deck")
    const dead = Object.entries(findWords.synonyms).flatMap(([word, meant]) =>
      meant.flatMap(wordsOf).some((each) => !rarity.has(each)) || wordsOf(word).join() !== word ? [word] : [],
    )
    expect(dead).toEqual([])
  })

  it("keeps each plain drawing one word", () => {
    expect(findWords.plainDrawings.filter((word) => wordsOf(word).length !== 1)).toEqual([])
  })

  it("answers the same order every time", () => {
    const once = findScored("compare two options side by side", "deck").map(({ unit }) => unit.name)
    expect(findScored("compare two options side by side", "deck").map(({ unit }) => unit.name)).toEqual(once)
  })

  it("gives every block at least one purpose kind", () => {
    const bare = findIndex("deck")
      .units.filter(({ unit, purposes: served }) => unit.kind === "block" && served.size === 0)
      .map(({ unit }) => unit.name)
    expect(bare).toEqual([])
  })

  it("uses every entry of the purpose words: each names a need, job or evidence line, and each purpose serves a block", () => {
    const lines = new Set<string>(Object.values(jobEvidence).flat())
    const served = new Set(findIndex("deck").units.flatMap(({ purposes: each }) => [...each]))
    const unused = Object.entries(purposes).flatMap(([purpose, held]) => [
      ...(served.has(purpose) ? [] : [purpose]),
      ...(held.needs ?? []).filter((need) => !Object.hasOwn(needs, need)),
      ...(held.jobs ?? []).filter((job) => !Object.hasOwn(slideJobDescriptions, job)),
      ...(held.evidence ?? []).filter((line) => !lines.has(line)),
      ...held.says.filter((word) => wordsOf(word).length > 1 || /[^a-z0-9]/.test(word)),
    ])
    const lifts = Object.keys(findPurposes.lifts).filter((kind) => kind !== "style" && kind !== "guide")
    expect([...unused, ...lifts]).toEqual([])
  })

  it("reads only the start of a long query", () => {
    const start = "revenue by region for each quarter "
    const long = start.repeat(Math.ceil(100_000 / start.length))
    const names = (query: string) => findScored(query, "deck").map(({ unit }) => unit.name)
    expect(names(long)).toEqual(names(long.slice(0, queryLength)))
  })

  it("calls an answer weak when the first hit covers under half the ask", () => {
    expect(weakOf(findScored("funnel with stages", "deck"))).toBe(false)
    expect(weakOf(findScored("a crossword puzzle about our revenue", "deck"))).toBe(true)
  })

  it("gives the last slot to another kind only when it covers half the ask, and otherwise keeps the rank", () => {
    const ranked = findScored("funnel with stages", "deck")
    const shown = shownOf(ranked, 5)
    expect(shown.slice(0, 4)).toEqual(ranked.slice(0, 4))
    const [other] = ranked
      .slice(4)
      .filter(({ unit, coverage }) => unit.kind !== "block" && coverage >= 0.5)
      .toSorted((a, b) => b.score - a.score)
    expect(shown[4]).toEqual(other ?? ranked[4])
  })

  it("gives every offered block three asks in a person's words, none naming the block and none given to two blocks", () => {
    const given = new Map<string, string[]>()
    const problems = offeredBlocks().flatMap(({ name: block }) => {
      const asks = examplesOf(block)
      for (const ask of asks) given.set(ask.toLowerCase(), [...(given.get(ask.toLowerCase()) ?? []), block])
      const named = new RegExp(`\\b${block.replaceAll("-", "[- ]")}\\b`, "i")
      return [
        ...(asks.length === 3
          ? []
          : [
              `${block} has ${String(asks.length)} asks in find-examples.json: write three a person would give an agent when ${block} is the right answer, each in their own words, under 15 words, without the block's name`,
            ]),
        ...asks.filter((ask) => named.test(ask)).map((ask) => `${block}: "${ask}" says the block's name`),
      ]
    })
    const shared = [...given].flatMap(([ask, blocks]) =>
      blocks.length > 1 ? [`"${ask}" is given to ${blocks.join(" and ")}`] : [],
    )
    const indexed = new Set(findIndex("deck").units.map(({ unit }) => unit.name))
    const stray = Object.keys(findExamples).flatMap((name) =>
      indexed.has(name) ? [] : [`${name} in find-examples.json names no offered block or guide`],
    )
    expect([...problems, ...shared, ...stray]).toEqual([])
  })

  it("keeps a piece's size beside what it is for", () => {
    const cover = findIndex("deck").units.find(({ unit }) => unit.name === "kit/logo-cover")!.unit
    expect(cover.size).toBe("1440 by 600")
  })

  it("keeps a piece's placement in what it is for", () => {
    const cover = findIndex("deck").units.find(({ unit }) => unit.name === "kit/logo-cover")!.unit
    expect(cover.for).toBe(
      "`Logo`, `Title`, `Audience` and `Date` open a deck for one client. Place it at `layout.margin.side` and `layout.region.title.y`.",
    )
  })
})

describe("the fill-the-body guide and the blocks", () => {
  const questions = [...blockDefinitions.keys(), "question", "list", "agenda", "checklist", "decision tree"]
  it.each(questions)("never shows the fill-the-body guide among the hits find shows for %s", (query) => {
    const shown = shownOf(findScored(query, "deck"), 5)
    expect(shown.map(({ unit }) => unit.name)).not.toContain("fill-the-body")
  })
})

const drawnOn = products.filter((product) => product !== "motion")

it.each(drawnOn)("puts the illustrate guide first for each picture to draw on a %s", (product) => {
  for (const query of [
    "draw a tree",
    "draw a scene of a market",
    "draw a cat",
    "draw a scene",
    "draw a person at a table",
    "draw a cat in a box",
    "custom illustrated icon set",
  ])
    expect(findScored(query, product)[0]?.unit.name, query).toBe("illustrate")
})

it.each(drawnOn)("sends each wish for a drawing on a %s to the illustrate guide", (product) => {
  for (const query of [
    "illustration",
    "draw a person",
    "draw an animal",
    "illustrate a hand",
    "mascot",
    "draw a character",
    "illustrated scene",
    "custom illustrated icon set",
  ])
    expect(
      findScored(query, product)
        .slice(0, 3)
        .map(({ unit }) => unit.name),
      query,
    ).toContain("illustrate")
})

it.each(products)("leads each wish for an icon, a shape or a chart on a %s to another guide first", (product) => {
  for (const query of [
    "draw an icon",
    "icon set",
    "draw a small arrow",
    "draw a circle",
    "draw a line",
    "draw a chart",
    "draw a graph",
    "draw a diagram",
    "draw a table",
    "draw a box",
    "draw boxes",
    "draw a map",
    "draw a shape",
    "draw a square",
    "draw a funnel",
    "draw a matrix",
    "draw a timeline",
    "draw an underline",
    "draw a logo",
  ])
    expect(
      findScored(query, product)
        .slice(0, 3)
        .map(({ unit }) => unit.name),
      query,
    ).not.toContain("illustrate")
})
