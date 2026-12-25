import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const start = (product: doom.Product = "deck") => {
  const made = doom.doomFromTree({
    theme: testTheme,
    slides: [
      { name: "Title", children: [] },
      { name: "Plan", children: [] },
      { name: "Spare", children: [] },
    ],
  }).doom
  const deck = doom.deckNode(made)!
  return product === "deck" ? made : { ...made, nodes: new Map(made.nodes).set(deck.id, { ...deck, product }) }
}
const estimate = doom.measureWith({})

type Answer = Record<string, any>
type Asked = { readonly format: string; readonly slides: readonly string[]; readonly names: readonly string[] }

function agent({ exporting = true, product = "deck" }: { exporting?: boolean; product?: doom.Product } = {}) {
  const asked: Asked[] = []
  const exportDeck: DeckHost["exportDeck"] = async (_deck, fold, { format, slides }) => {
    asked.push({ format, slides, names: slides.map((slide) => fold.nodes.get(slide)?.name ?? "") })
    return {
      ok: true,
      url: `https://files.example/${String(asked.length)}`,
      expires: "2026-12-22T10:15:00.000Z",
      file: `Deck.${format}`,
      bytes: 100,
    }
  }
  const host: DeckHost = {
    ...memoryDecks(() => start(product)),
    measure: async () => ({ measure: estimate, missing: new Map() }),
    ...(exporting ? { exportDeck } : {}),
  }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => "minted" }
  const call = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool(
      "airdesign_execute",
      deck === undefined ? { script } : { deck, script },
      session,
      host,
    )
    return result.fields as Answer
  }
  const made = async () => (await call("createDeck()")) as { deck: string; slides: string[] }
  return { call, made, asked }
}

describe("an export in an execute answer", () => {
  it("links the deck as it stands once the script's edit landed", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call(
      `update({ target: "${slides[0]!}", name: "Renamed" }); exportDeck({ format: "pdf" })`,
      deck,
    )
    expect(answer.ok).toBe(true)
    expect(by.asked).toEqual([{ format: "pdf", slides, names: ["Renamed", "Plan", "Spare"] }])
    expect(answer.exports).toEqual([
      {
        format: "pdf",
        url: "https://files.example/1",
        expires: "2026-12-22T10:15:00.000Z",
        file: "Deck.pdf",
        slides,
        bytes: 100,
      },
    ])
    expect(String(answer.note)).toContain("before its link expires")
  })

  it("leaves skipped slides out of a whole-deck PDF or PNG, and keeps them in a PPTX", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    await by.call(`update({ target: "${slides[1]!}", skipped: true })`, deck)
    const answer = await by.call(
      `exportDeck({ format: "pdf" }); exportDeck({ format: "png" }); exportDeck({ format: "pptx" })`,
      deck,
    )
    const kept = [slides[0], slides[2]]
    expect(by.asked.map(({ format, slides }) => [format, slides])).toEqual([
      ["pdf", kept],
      ["png", kept],
      ["pptx", slides],
    ])
    expect(answer.exports.map((each: Answer) => each.slides)).toEqual([kept, kept, slides])
    expect(String(answer.note)).toContain("a zip with one PNG per slide")
  })

  it("exports the slides it names in deck order, and says which one the script removed", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call(
      `exportDeck({ format: "png", slides: ["${slides[2]!}", "${slides[0]!}"] }); remove({ target: "${slides[0]!}" })`,
      deck,
    )
    expect(by.asked.map(({ slides }) => slides)).toEqual([[slides[2]]])
    expect(String(answer.note)).toContain(`No ${slides[0]!} in the png export: it is no longer on the deck.`)
    expect(String(answer.note)).not.toContain("a zip")
  })

  it("refuses a format it does not make, and an id that is not a slide on the deck", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const layer = (await by.call(`insert({ parent: "${slides[0]!}", kind: "text", text: "Hi" })`, deck)).result
    for (const script of [
      `exportDeck({ format: "docx" })`,
      "exportDeck({})",
      `exportDeck({ format: "pdf", slides: "${slides[0]!}" })`,
      `exportDeck({ format: "pdf", slides: [] })`,
      `exportDeck({ format: "pdf", slides: ["${String(layer)}"] })`,
    ])
      expect(await by.call(script, deck), script).toMatchObject({ ok: false, refusal: "field", verb: "exportDeck" })
    expect(await by.call(`exportDeck({ format: "pdf", slides: ["nowhere"] })`, deck)).toMatchObject({
      ok: false,
      refusal: "dead",
    })
    expect(by.asked).toEqual([])
  })

  it("makes three exports a call, and says to ask for the rest in another", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call(
      slides.map((slide) => `exportDeck({ format: "pdf", slides: ["${slide}"] })`).join("; ") +
        `; exportDeck({ format: "pptx" })`,
      deck,
    )
    expect(by.asked).toHaveLength(3)
    expect(answer.exports).toHaveLength(3)
    expect(String(answer.note)).toContain("Exports of the first 3 asks only. Ask for the rest in another call.")
  })

  it("says a server that cannot export made no file, and still answers the call", async () => {
    const by = agent({ exporting: false })
    const { deck } = await by.made()
    const answer = await by.call(`exportDeck({ format: "pdf" })`, deck)
    expect(answer.ok).toBe(true)
    expect(answer).not.toHaveProperty("exports")
    expect(String(answer.note)).toContain("No export: this server cannot export decks.")
  })
})

describe("an export of a page", () => {
  it("makes a PDF and a PNG", async () => {
    const by = agent({ product: "page" })
    const { deck, slides } = await by.made()
    const answer = await by.call(`exportDeck({ format: "pdf" }); exportDeck({ format: "png" })`, deck)
    expect(answer.ok).toBe(true)
    expect(by.asked.map(({ format, slides }) => [format, slides])).toEqual([
      ["pdf", slides],
      ["png", slides],
    ])
  })

  it("refuses a PPTX with what a page exports as, and lists only those formats", async () => {
    const by = agent({ product: "page" })
    const { deck } = await by.made()
    expect(await by.call(`exportDeck({ format: "pptx" })`, deck)).toMatchObject({
      ok: false,
      refusal: "field",
      field: "format",
      note: expect.stringContaining("A page does not export as PPTX. It exports as PDF or PNG."),
    })
    expect((await by.call(`exportDeck({ format: "docx" })`, deck)).note).toContain("One of pdf, png.")
    expect(by.asked).toEqual([])
  })

  it.each([
    { product: "page", file: "file", unit: "page" },
    { product: "deck", file: "deck", unit: "slide" },
  ] as const)("speaks of a $product in its own words when an export leaves something out", async (words) => {
    const { product, file, unit } = words
    const by = agent({ product })
    const { deck, slides } = await by.made()
    const [first, second] = slides
    const several = await by.call(
      `exportDeck({ format: "png", slides: ["${first!}", "${second!}", "${slides[2]!}"] }); remove({ targets: ["${first!}"] })`,
      deck,
    )
    expect(several.note).toContain(`No ${first!} in the png export: it is no longer on the ${file}.`)
    expect(several.note).toContain(`curl -o ${file}.pdf`)
    expect(several.note).toContain(`A PNG export of more than one ${unit} is a zip with one PNG per ${unit}.`)
    const none = await by.call(
      `exportDeck({ format: "png", slides: ["${second!}"] }); remove({ targets: ["${second!}"] })`,
      deck,
    )
    expect(none.note).toContain(`No png export: none of its ${unit}s is on the ${file}.`)
    const unable = agent({ product, exporting: false })
    const made = await unable.made()
    expect((await unable.call('exportDeck({ format: "pdf" })', made.deck)).note).toContain(
      `No export: this server cannot export ${file}s.`,
    )
  })

  it("keeps the deck's words for a format it does not make", async () => {
    const by = agent()
    const { deck } = await by.made()
    expect((await by.call(`exportDeck({ format: "docx" })`, deck)).note).toContain(
      "field format. The wrong form. Accepted form: One of pdf, pptx, png.",
    )
  })
})

describe("what only Present uses", () => {
  const fields = [
    [`transition: { kind: "fade", ms: 300 }`, "takes no transition. It exports as PDF or PNG"],
    [`notes: "Say this"`, "Put the words on the page as text."],
    [`skipped: true`, "name the others in exportDeck({ format, slides })"],
  ] as const

  it.each(fields)(
    "refuses %s on a page, through update, insert and a loop, and lands nothing",
    async (field, words) => {
      const by = agent({ product: "page" })
      const { deck, slides } = await by.made()
      for (const script of [
        `update({ target: "${slides[0]!}", ${field} })`,
        `insert({ kind: "slide", ${field} })`,
        `for (const target of get().slides) update({ target: target.id ?? target, name: "Renamed", ${field} })`,
      ])
        expect(await by.call(script, deck), script).toMatchObject({
          ok: false,
          refusal: "field",
          field: field.split(":")[0],
          note: expect.stringContaining(words),
        })
      const read = await by.call("get()", deck)
      expect(read.result.slides).toHaveLength(3)
      expect(JSON.stringify(read)).not.toContain("Renamed")
    },
  )

  it("refuses each on a film in a film's words, and never sends its person to an export", async () => {
    const by = agent({ product: "motion" })
    const { deck, slides } = await by.made()
    for (const [field, words] of [
      [fields[0][0], "A film has no Present, so it takes no transition. A share link shows it."],
      [fields[1][0], "Put the words on the shot as text."],
      [fields[2][0], "A film has no Present to be skipped in."],
    ] as const) {
      const { note } = await by.call(`update({ target: "${slides[0]!}", ${field} })`, deck)
      expect(note).toContain(words)
      expect(note).not.toMatch(/export/i)
    }
  })

  it("lets a page put each back to nothing, and a copied page carries none of them", async () => {
    const by = agent({ product: "page" })
    const { deck, slides } = await by.made()
    const clear = `update({ target: "${slides[0]!}", notes: "", skipped: false, transition: { kind: "none", ms: 0 } })`
    expect(await by.call(`${clear}; copy({ target: "${slides[0]!}" })`, deck)).toMatchObject({ ok: true })
  })

  it("still lands all three on a deck", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const set = `update({ target: "${slides[0]!}", ${fields.map(([field]) => field).join(", ")} })`
    expect(await by.call(set, deck)).toMatchObject({ ok: true })
  })
})

describe("a present link asked of an agent", () => {
  it("says a page has no Present, open or named by id, and tells a deck's person to use Present", async () => {
    for (const [product, words] of [
      ["page", "A page has no Present, so it has no present link, and nothing changed. A share link shows its pages"],
      ["motion", "A film has no Present, so it has no present link, and nothing changed. A share link shows its shots"],
      ["deck", "with Present for a present link"],
    ] as const) {
      const by = agent({ product })
      const { deck } = await by.made()
      for (const answer of [
        await by.call("presentLink({ on: true })", deck),
        await by.call(`presentLink({ deck: "${deck}", on: true })`),
      ])
        expect(answer).toMatchObject({ ok: false, note: expect.stringContaining(words) })
    }
  })
})
