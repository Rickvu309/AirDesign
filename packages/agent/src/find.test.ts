import * as doom from "@airdesign/doom"
import { blocks, guides, styles } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { foundBytes } from "./budget.js"
import { brandImages } from "./testing/brand-logos.js"
import { memoryDecks, started } from "./testing/memory-decks.js"

function agent() {
  const decks = memoryDecks(started)
  const estimate = doom.measureWith({})
  const host: DeckHost = {
    ...decks,
    images: brandImages,
    measure: async () => ({ measure: estimate, missing: new Map() }),
  }
  let calls = 0
  const session: Session = { agent: "find", mint: () => `minted${String(calls)}` }
  const execute = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return answer.fields as Record<string, unknown>
  }
  return { execute }
}

type Hit = { readonly kind: string; readonly name: string; readonly for: string; readonly use: string }
type Found = {
  readonly found: readonly (Hit & Record<string, unknown>)[]
  readonly close?: number
  readonly more: number
  readonly next?: string
}

async function found(script: string): Promise<Found> {
  const { execute } = agent()
  const deck = (await execute("createDeck()")).deck as string
  const answer = await execute(script, deck)
  expect(answer.ok, JSON.stringify(answer)).toBe(true)
  return answer.result as Found
}

describe("find", () => {
  it("answers the funnel block first for a funnel with stages, with what placing it needs", async () => {
    const { found: hits } = await found('find({ query: "funnel with stages" })')
    expect(hits[0]).toMatchObject({
      kind: "block",
      name: "funnel",
      for: "Show drop-off through stages.",
      use: 'insert({ kind: "block", block: "funnel", parent, stages })',
      guide: "kit/funnel",
    })
    expect(hits[0]).not.toHaveProperty("props")
  })

  it("vouches for no hit: a clear answer gives the hits and the count of the rest, nothing more", async () => {
    expect(Object.keys(await found('find({ query: "funnel with stages" })')).sort()).toEqual(["found", "more"])
  })

  it("says when no hit covers half the ask, with the guide to read, under the byte cap", async () => {
    const weak = await found('find({ query: "a crossword puzzle about our revenue" })')
    expect(weak.found.length).toBeGreaterThan(0)
    expect(weak).not.toHaveProperty("close")
    expect(weak).toMatchObject({
      next: 'No hit covers half your words. Read airdesign_read_skill({ name: "kit" }) to choose a block by the slide\'s job.',
    })
    expect(Buffer.byteLength(JSON.stringify({ found: weak.found, next: weak.next }))).toBeLessThanOrEqual(4_000)
    expect(await found('find({ query: "funnel with stages" })')).not.toHaveProperty("next")
  })

  it("gives a piece its size", async () => {
    const { found: hits } = await found(
      'find({ query: "title slide for a client pitch with their logo", kind: "piece" })',
    )
    expect(hits[0]).toMatchObject({ name: "kit/logo-cover", size: "1440 by 600" })
  })

  it("names each prop beside parent in the call to use, as insert takes them", async () => {
    const { found: hits } = await found('find({ query: "rank countries by revenue", kind: "block" })')
    const bar = blocks().find(({ name }) => name === "bar")!
    expect(hits[0]!.use).toBe(`insert({ kind: "block", block: "bar", parent, ${Object.keys(bar.props).join(", ")} })`)
  })

  it("searches a word that names a field every object has", async () => {
    const answer = await found('find({ query: "constructor" })')
    expect(Array.isArray(answer.found)).toBe(true)
  })

  it("keeps the found list itself under its byte cap", async () => {
    const answer = await found('find({ query: "text-columns" })')
    expect(Buffer.byteLength(JSON.stringify(answer.found))).toBeLessThanOrEqual(4_000)
  })

  it("places what it found in the same script", async () => {
    const { execute } = agent()
    const deck = (await execute("createDeck()")).deck as string
    const answer = await execute(
      'const [funnel] = find({ query: "funnel with stages", kind: "block" }).found\ninsert({ kind: "block", block: funnel.name, parent: get().slides[0] })\nget().layers',
      deck,
    )
    expect(answer.ok, JSON.stringify(answer)).toBe(true)
    expect(String(answer.result)).toContain("Funnel")
  })

  it("answers five hits under its byte cap and counts the rest", async () => {
    const answer = await found('find({ query: "compare estimates with uncertainty over time for each group" })')
    expect(answer.found.length).toBe(5)
    expect(Buffer.byteLength(JSON.stringify(answer))).toBeLessThanOrEqual(foundBytes)
    expect(answer.more).toBeGreaterThan(0)
  })

  it("lists as many hits as limit asks for, up to 50, and counts the rest", async () => {
    const query = "compare estimates with uncertainty over time for each group"
    const shown = await found(`find({ query: "${query}" })`)
    const asked = await found(`find({ query: "${query}", limit: 20 })`)
    expect(asked.found).toHaveLength(20)
    expect(asked.found.slice(0, 4)).toEqual(shown.found.slice(0, 4))
    expect(asked.found.length + asked.more).toBe(shown.found.length + shown.more)
  })

  it("refuses a limit that is not a whole number from 1 to 50, and names the range", async () => {
    const { execute } = agent()
    for (const limit of ["0", "51", "2.5", '"5"'])
      expect(await execute(`find({ query: "funnel", limit: ${limit} })`)).toMatchObject({
        ok: false,
        field: "limit",
        note: "Nothing landed. Operation 1 (find) at line 1: field limit. Give a whole number from 1 to 50, or leave limit out.",
      })
  })

  it("shows five hits whenever five match, within the byte cap, for every block's purpose and every style and guide name", async () => {
    const { execute } = agent()
    const deck = (await execute("createDeck()")).deck as string
    const asks = JSON.stringify([
      ...blocks().map(({ purpose }) => purpose),
      ...styles.map(({ id }) => id),
      ...guides("deck").map(({ name }) => name),
    ])
    const script = `${asks}.map((query) => [query, find({ query })]).filter(([, answer]) => answer.found.length < Math.min(5, answer.found.length + answer.more) || JSON.stringify(answer).length > ${String(foundBytes)}).map(([query]) => query)`
    const answer = await execute(script, deck)
    expect(answer.result).toEqual([])
  })

  it("keeps the last of five slots for the best unit of another kind that covers half the ask", async () => {
    const { found: hits } = await found('find({ query: "how long should a slide title be" })')
    expect(hits.slice(0, 4).map((hit) => hit.kind)).toEqual(["block", "block", "block", "block"])
    expect(hits[4]).toMatchObject({ kind: "guide", name: "title-length" })
  })

  it("routes a comic page to manga and its ink detail to manga-ink", async () => {
    const first = async (query: string) =>
      (await found(`find({ query: ${JSON.stringify(query)}, kind: "guide" })`)).found[0]
    expect(await first("draw a manga page with panels and speech balloons")).toMatchObject({ name: "manga" })
    expect(await first("curved hatching and screentone")).toMatchObject({ name: "manga-ink" })
    expect(await first("trace scanned ink art into paths")).toMatchObject({ name: "manga-ink" })
  })

  it("narrows to one kind", async () => {
    const { found: hits } = await found('find({ query: "dark keynote on a big screen", kind: "style" })')
    expect(hits.map((hit) => hit.kind)).toEqual(hits.map(() => "style"))
    expect(hits[0]).toMatchObject({ name: "house", use: 'variables({ style: "house" })' })
  })

  it("never refuses a search: no match answers an empty list and the guide to read", async () => {
    expect(await found('find({ query: "qqqq zzzz" })')).toEqual({
      found: [],
      more: 0,
      next: 'Read airdesign_read_skill({ name: "kit" }) to choose a block by the slide\'s job.',
    })
    expect(await found('find({ query: "pitch", kind: "template" })')).toMatchObject({
      found: [],
      next: "Templates are decks and pages people published: templates({ query }) finds them.",
    })
    expect(await found('find({ query: "label", kind: "part" })')).toMatchObject({
      found: [],
      next: "kind is block, piece, style, guide, or leave it out to search them all.",
    })
  })

  it("finds every offered block by its own purpose, but two that neighbours' examples crowd to the hits' end", async () => {
    const { execute } = agent()
    const deck = (await execute("createDeck()")).deck as string
    const library = blocks().filter(({ offered }) => offered)
    const asked = JSON.stringify(library.map(({ name, purpose }) => [name, purpose]))
    const script = `${asked}.filter(([name, query]) => !find({ query, kind: "block" }).found.slice(0, 3).some((hit) => hit.name === name)).map(([name]) => name)`
    const answer = await execute(script, deck)
    const crowded = ["pie", "venn"]
    expect((answer.result as string[]).filter((name) => !crowded.includes(name))).toEqual([])
  })
})

describe("find with no deck", () => {
  it("answers before any deck exists, as it does on a deck", async () => {
    const { execute } = agent()
    const deckless = await execute('find({ query: "funnel with stages" })')
    expect(deckless).toMatchObject({ ok: true, note: "Nothing changed: the script read no deck." })
    expect(deckless.result).toEqual(await found('find({ query: "funnel with stages" })'))
  })

  it("refuses its own fields as it does on a deck", async () => {
    const { execute } = agent()
    const deck = (await execute("createDeck()")).deck as string
    for (const script of ["find({ words: 1 })", "find({})", 'find("funnel")', 'icons({ query: "cloud", pack: "x" })'])
      expect(await execute(script)).toEqual(await execute(script, deck))
    expect(await execute("find({ words: 1 })")).toMatchObject({
      ok: false,
      op: 1,
      verb: "find",
      field: "words",
      note: "Nothing landed. Operation 1 (find) at line 1: find takes no words. Its fields: query, kind, limit.",
    })
  })

  it("finds fonts by feel and palettes by mood, ready to set on a deck", async () => {
    const { execute } = agent()
    const deck = (await execute("createDeck()")).deck as string
    const set = await execute(
      `const [type] = fonts({ query: "elegant serif vietnamese", count: 1 })
      const [paint] = palettes({ query: "calm spa" })
      variables({ colors: paint.colors, fonts: { heading: type.font } })
      ;({ type, paint })`,
      deck,
    )
    expect(set).toMatchObject({
      ok: true,
      result: { type: { font: "Playfair Display" }, paint: { name: "Quiet spa" } },
    })
    const { paint } = set.result as { paint: { colors: Record<string, string> } }
    expect((await execute("variables({}).colors", deck)).result).toMatchObject(paint.colors)
  })

  it.each([
    ["fonts({})", "query"],
    ['palettes({ query: " " })', "query"],
    ['fonts({ query: "tea", count: null })', "count"],
    ["looks({})", "query"],
    ['looks({ query: "tea", count: 0 })', "count"],
    ['palettes({ query: "calm", count: 25 })', "count"],
  ])("refuses %s and names %s", async (script, field) => {
    expect(await agent().execute(script)).toMatchObject({ ok: false, field })
  })

  it("gives three looks for a subject and the next step, and says when nothing suits", async () => {
    const { execute } = agent()
    const { looks, next } = (await execute('looks({ query: "vinyl soul night" })')).result as {
      looks: readonly { name: string }[]
      next: string
    }
    expect(looks).toHaveLength(3)
    expect(looks[0]!.name).toBe("Record sleeve")
    expect(next).toContain("A brand, template or look the person gave comes first")
    expect((await execute('looks({ query: "zzz" }).next')).result).toContain("Nothing suits")
  })

  it("still refuses a call that reads a deck, and names it", async () => {
    const { execute } = agent()
    expect(await execute('find({ query: "funnel" })\nget()')).toMatchObject({
      ok: false,
      note: "Nothing landed. Operation 2 (get) reads a deck: send a deck id to read or edit a deck.",
    })
    expect(await execute('get()\nfind({ query: "funnel" })')).toMatchObject({
      ok: false,
      note: "Nothing landed. Send a deck id to read or edit a deck.",
    })
  })
})
