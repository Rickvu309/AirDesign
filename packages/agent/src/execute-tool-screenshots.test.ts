import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import type { SheetTile, SlideShot } from "./deck-host.js"
import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { testTheme } from "@airdesign/doom/testing"

const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] }).doom
const estimate = doom.measureWith({})

type Answer = Record<string, any>

function agent(more: Partial<DeckHost> = {}) {
  const host: DeckHost = {
    ...memoryDecks(start),
    measure: async () => ({ measure: estimate, missing: new Map() }),
    ...more,
  }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => "minted" }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool(`airdesign_${name}`, args, session, host)
    return { ...result, fields: result.fields as Answer }
  }
  const made = async () =>
    (await call("execute", { script: "createDeck()" })).fields as { deck: string; slides: string[] }
  return { call, made }
}

describe("screenshots in an execute answer", () => {
  it("says at once that no tab is open when none watches the deck", async () => {
    const by = agent({ screenshots: async () => "no painter" })
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", { deck, script: `screenshot({ target: "${slides[0]!}" })` })
    expect(answer.ok).toBe(true)
    expect(String(answer.fields.note)).toContain("none is open")
    expect(answer.screenshots).toEqual([])
  })

  it("adds the open tab's screenshot of each slide asked for, once for the call", async () => {
    let asked = 0
    const by = agent({
      screenshots: async (_deck, _fold, slides) => {
        asked += 1
        return new Map(slides.map((slide) => [slide, "QUFB"]))
      },
    })
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `const s = insert({ kind: "slide" }); screenshot({ target: s }); screenshot({ target: "${slides[0]!}" }); screenshot({ target: s })`,
    })
    expect(asked).toBe(1)
    expect(answer.fields.screenshots).toHaveLength(2)
    expect(answer.fields).not.toHaveProperty("slide")
    expect(answer.screenshots).toEqual(["QUFB", "QUFB"])
  })

  it("takes up to the limit a screenshot asks for, past the 4 a call takes by default", async () => {
    const by = agent({ screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "QUFB"])) })
    const { deck } = await by.made()
    const six = (limit: string) =>
      `Array.from({ length: 6 }, () => insert({ kind: "slide" })).forEach((s) => screenshot({ target: s${limit} }))`
    const plain = await by.call("execute", { deck, script: six("") })
    expect(plain.fields.screenshots).toHaveLength(4)
    expect(String(plain.fields.note)).toContain("Screenshots of the first 4 slides asked for only.")
    const asked = await by.call("execute", { deck, script: six(", limit: 6") })
    expect(asked.fields.screenshots).toHaveLength(6)
    expect(asked.screenshots).toHaveLength(6)
    expect(String(asked.fields.note)).not.toContain("asked for only")
    const sized = await by.call("execute", { deck, script: six(", limit: 5, width: 640") })
    expect(sized.fields.screenshots).toHaveLength(5)
    const past = await by.call("execute", { deck, script: six(", limit: 11") })
    expect(past.fields).toMatchObject({ ok: false, field: "limit" })
    expect(String(past.fields.note)).toContain("Give a whole number from 1 to 10, or leave limit out.")
  })

  it("paints no slide the same script removed, and says it is gone", async () => {
    const asked: string[] = []
    const by = agent({
      screenshots: async (_deck, _fold, slides) => {
        asked.push(...slides)
        return new Map(slides.map((slide) => [slide, "QUFB"]))
      },
    })
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `const s = insert({ kind: "slide" }); screenshot({ target: s }); screenshot({ target: "${slides[0]!}" }); remove({ target: s })`,
    })
    expect(asked).toEqual([slides[0]])
    expect(answer.fields.screenshots).toEqual([slides[0]])
    expect(answer.screenshots).toEqual(["QUFB"])
    expect(String(answer.fields.note)).toMatch(/No screenshot of \S+: it is no longer on the deck\./)
  })

  it("asks for one picture width a call, the widest asked, 1280 when none is asked, and refuses one past the slide", async () => {
    const widths: (number | undefined)[] = []
    const by = agent({
      screenshots: async (_deck, _fold, slides, width) => {
        widths.push(width)
        return new Map(slides.map((slide) => [slide, "QUFB"]))
      },
    })
    const { deck, slides } = await by.made()
    const target = JSON.stringify(slides[0])
    await by.call("execute", { deck, script: `screenshot({ target: ${target} })` })
    await by.call("execute", {
      deck,
      script: `const s = insert({ kind: "slide" }); screenshot({ target: s, width: 640 }); screenshot({ target: ${target}, width: 1920 })`,
    })
    await by.call("execute", {
      deck,
      script: `screenshot({ target: ${target}, width: 640 }); screenshot({ target: ${target} })`,
    })
    expect(widths).toEqual([1280, 1920, 1280])
    const wide = await by.call("execute", { deck, script: `screenshot({ target: ${target}, width: 1921 })` })
    expect(wide.ok).toBe(false)
    expect(String(wide.fields.note)).toContain("from 320 to 1920, or leave width out for 1280")
  })
})

describe("a contact sheet of the whole deck in an execute answer", () => {
  const shotOf = (slide: string) => `shot-${slide}`
  const painting = (asked: (readonly string[])[], leave: ReadonlyMap<string, SlideShot | undefined> = new Map()) =>
    (async (_deck, _fold, slides) => {
      asked.push(slides)
      return new Map(
        slides.flatMap((slide) => {
          if (!leave.has(slide)) return [[slide, shotOf(slide)] as const]
          const left = leave.get(slide)
          return left === undefined ? [] : [[slide, left] as const]
        }),
      )
    }) satisfies DeckHost["screenshots"]
  const sheeting = (sheets: (readonly SheetTile[])[], lost: (tiles: readonly SheetTile[]) => boolean = () => false) =>
    (async (_size, tiles) => {
      sheets.push(tiles)
      return lost(tiles) ? undefined : `sheet-${String(tiles[0]!.number)}`
    }) satisfies DeckHost["sheet"]
  const numbered = (slides: readonly string[], from = 1) =>
    slides.map((slide, at) => ({ number: from + at, shot: shotOf(slide) }))

  async function deckOf(by: ReturnType<typeof agent>, more: number) {
    const { deck, slides } = await by.made()
    const added = await by.call("execute", {
      deck,
      script: `Array.from({ length: ${String(more)} }, () => insert({ kind: "slide" }))`,
    })
    return { deck, slides: [slides[0]!, ...(added.fields.result as string[])] }
  }

  it("paints every slide once and lays them on one sheet numbered in deck order", async () => {
    const asked: (readonly string[])[] = []
    const sheets: (readonly SheetTile[])[] = []
    const by = agent({ screenshots: painting(asked), sheet: sheeting(sheets) })
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `const a = insert({ kind: "slide" }); const b = insert({ kind: "slide", after: "${slides[0]!}" }); screenshot(); [a, b]`,
    })
    const [a, b] = answer.fields.result as string[]
    const order = [slides[0]!, b!, a!]
    expect(asked).toEqual([expect.arrayContaining(order)])
    expect(asked[0]).toHaveLength(3)
    expect(sheets).toEqual([numbered(order)])
    expect(answer.screenshots).toEqual(["sheet-1"])
    expect(answer.fields.sheets).toEqual([order])
    expect(answer.fields).not.toHaveProperty("screenshots")
  })

  it("splits 26 slides into two even sheets of 13", async () => {
    const sheets: (readonly SheetTile[])[] = []
    const by = agent({ screenshots: painting([]), sheet: sheeting(sheets) })
    const { deck, slides } = await deckOf(by, 25)
    const answer = await by.call("execute", { deck, script: "screenshot()" })
    expect(sheets).toEqual([numbered(slides.slice(0, 13)), numbered(slides.slice(13), 14)])
    expect(answer.screenshots).toEqual(["sheet-1", "sheet-14"])
    expect(answer.fields.sheets).toEqual([slides.slice(0, 13), slides.slice(13)])
  })

  it("names the slides whose sheet did not come back, and answers the one that did", async () => {
    const by = agent({ screenshots: painting([]), sheet: sheeting([], (tiles) => tiles[0]!.number === 14) })
    const { deck, slides } = await deckOf(by, 25)
    const answer = await by.call("execute", { deck, script: "screenshot()" })
    expect(answer.screenshots).toEqual(["sheet-1"])
    expect(answer.fields.sheets).toEqual([slides.slice(0, 13)])
    expect(String(answer.fields.note)).toContain(
      "No contact sheet came back for slides 14 to 26. Ask again in a few seconds, or use get for measured boxes and problems.",
    )
  })

  it("leaves a slide with no screenshot blank on the sheet and says why", async () => {
    const sheets: (readonly SheetTile[])[] = []
    const leave = new Map<string, SlideShot | undefined>()
    const by = agent({ screenshots: painting([], leave), sheet: sheeting(sheets) })
    const { deck, slides } = await deckOf(by, 3)
    leave
      .set(slides[1]!, undefined)
      .set(slides[2]!, { failure: "fonts" })
      .set(slides[3]!, { failure: "refused", note: "busy" })
    const answer = await by.call("execute", { deck, script: "screenshot()" })
    expect(sheets).toEqual([
      [
        { number: 1, shot: shotOf(slides[0]!) },
        { number: 2, shot: undefined },
        { number: 3, shot: undefined },
        { number: 4, shot: undefined },
      ],
    ])
    expect(answer.screenshots).toEqual(["sheet-1"])
    expect(String(answer.fields.note)).toContain(
      "Slide 2 is blank on the sheet: not painted in time. Slides 3 and 4 are blank on the sheet: could not be painted. Use get for measured boxes and problems.",
    )
  })

  it("says no contact sheet came back when the host lays none", async () => {
    const by = agent({ screenshots: painting([]) })
    const { deck } = await by.made()
    const answer = await by.call("execute", { deck, script: "screenshot()" })
    expect(answer.screenshots).toEqual([])
    expect(answer.fields).not.toHaveProperty("sheets")
    expect(String(answer.fields.note)).toContain(
      "No contact sheet came back. Ask again in a few seconds, or use get for measured boxes and problems.",
    )
  })

  it("answers the slide asked for first, then the sheet, from one round of screenshots", async () => {
    const asked: (readonly string[])[] = []
    const by = agent({ screenshots: painting(asked), sheet: sheeting([]) })
    const { deck, slides } = await deckOf(by, 2)
    const answer = await by.call("execute", {
      deck,
      script: `screenshot(); screenshot({ target: "${slides[2]!}" })`,
    })
    expect(asked).toHaveLength(1)
    expect([...asked[0]!].sort()).toEqual([...slides].sort())
    expect(answer.screenshots).toEqual([shotOf(slides[2]!), "sheet-1"])
    expect(answer.fields.screenshots).toEqual([slides[2]])
    expect(answer.fields.sheets).toEqual([slides])
  })

  it("paints a slide asked at another width apart, and the sheet at the usual width", async () => {
    const asked: [readonly string[], number | undefined][] = []
    const sheets: (readonly SheetTile[])[] = []
    const by = agent({
      screenshots: async (_deck, _fold, slides, width) => {
        asked.push([slides, width])
        return new Map(slides.map((slide) => [slide, `${String(width ?? "usual")}-${slide}`]))
      },
      sheet: sheeting(sheets),
    })
    const { deck, slides } = await deckOf(by, 2)
    const answer = await by.call("execute", {
      deck,
      script: `screenshot(); screenshot({ target: "${slides[2]!}", width: 1920 })`,
    })
    expect(asked).toEqual(
      expect.arrayContaining([
        [[slides[2]], 1920],
        [slides, undefined],
      ]),
    )
    expect(asked).toHaveLength(2)
    expect(sheets).toEqual([slides.map((slide, at) => ({ number: at + 1, shot: `usual-${slide}` }))])
    expect(answer.screenshots).toEqual([`1920-${slides[2]!}`, "sheet-1"])
  })
})
