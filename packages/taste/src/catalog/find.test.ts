import { describe, expect, it } from "vitest"

import { needs } from "../families/kit/needs.js"
import { jobEvidence, slideJobDescriptions } from "../families/kit/slide-jobs.js"
import findPurposes from "./find-purposes.json" with { type: "json" }
import findWords from "./find-words.json" with { type: "json" }
import { closeOf, findIndex, findScored, purposes, queryLength, wordsOf } from "./find.js"

describe("find's index", () => {
  it("gives every unit a line on what it is for and words beyond its name", () => {
    const bare = findIndex()
      .units.filter(({ unit, weights }) => {
        const named = new Set(wordsOf(unit.name))
        return unit.for.trim() === "" || [...weights.keys()].every((word) => named.has(word))
      })
      .map(({ unit }) => `${unit.kind} ${unit.name}`)
    expect(bare).toEqual([])
  })

  it("fits every unit alone in a find answer", () => {
    const large = findIndex()
      .units.filter(({ unit }) => Buffer.byteLength(JSON.stringify(unit)) > 4_000)
      .map(({ unit }) => unit.name)
    expect(large).toEqual([])
  })

  it("keeps each synonym one word, pointing at words the catalog holds", () => {
    const { rarity } = findIndex()
    const dead = Object.entries(findWords.synonyms).flatMap(([word, meant]) =>
      meant.flatMap(wordsOf).some((each) => !rarity.has(each)) || wordsOf(word).join() !== word ? [word] : [],
    )
    expect(dead).toEqual([])
  })

  it("answers the same order every time", () => {
    const once = findScored("compare two options side by side").map(({ unit }) => unit.name)
    expect(findScored("compare two options side by side").map(({ unit }) => unit.name)).toEqual(once)
  })

  it("gives every block at least one purpose kind", () => {
    const bare = findIndex()
      .units.filter(({ unit, purposes: served }) => unit.kind === "block" && served.size === 0)
      .map(({ unit }) => unit.name)
    expect(bare).toEqual([])
  })

  it("uses every entry of the purpose words: each names a need, job or evidence line, and each purpose serves a block", () => {
    const lines = new Set<string>(Object.values(jobEvidence).flat())
    const served = new Set(findIndex().units.flatMap(({ purposes: each }) => [...each]))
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
    const names = (query: string) => findScored(query).map(({ unit }) => unit.name)
    expect(names(long)).toEqual(names(long.slice(0, queryLength)))
  })

  it("counts the leading hits that score close to the first, and every hit when the first covers little of the ask", () => {
    expect(closeOf(findScored("funnel with stages").slice(0, 5))).toBe(1)
    expect(closeOf(findScored("waterfal chart of profit").slice(0, 5))).toBe(5)
  })

  it("keeps a piece's placement in what it is for", () => {
    const cover = findIndex().units.find(({ unit }) => unit.name === "kit/logo-cover")!.unit
    expect(cover.for).toBe(
      "`Logo`, `Title`, `Audience` and `Date` open a deck for one client. Place it at `layout.margin.side` and `layout.region.title.y`.",
    )
  })
})
