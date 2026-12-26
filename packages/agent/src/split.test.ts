import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session, type SplitPart } from "./index.js"
import { brandImages } from "./testing/brand-logos.js"
import { memoryDecks, started } from "./testing/memory-decks.js"
import { photoStandIn } from "./testing/photo-stand-in.js"
import { splitScreen } from "./testing/split-screen.js"

type Answers = Awaited<ReturnType<ReturnType<typeof photoStandIn>["split"]>>

async function opened() {
  const decks = memoryDecks(started)
  const photo = photoStandIn()
  const later: Answers[] = []
  const split: typeof photo.split = async (...asked) => {
    const usual = await photo.split(...asked)
    return later.shift() ?? usual
  }
  const host: DeckHost = {
    ...decks,
    images: brandImages,
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
    photo: { ...photo, split },
  }
  let calls = 0
  const session: Session = { agent: "split", mint: () => `minted${String(calls)}` }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    return (await callTool(`airdesign_${name}`, args, session, host)).fields as Record<string, any>
  }
  const deck = (await call("execute", { script: "createDeck()" })).deck as DeckId
  const run = (script: string) => call("execute", { deck, script: `const slide = get().slides[0]\n${script}` })
  const insert = async () => {
    const box = "{ x: 600, y: 300, w: 600, h: 400 }"
    const under = `insert({ parent: slide, kind: "shape", name: "Behind", box: ${box} })`
    const over = `insert({ parent: slide, kind: "shape", name: "Over", box: { x: 610, y: 310, w: 20, h: 20 } })`
    const made = await run(
      `${under}; const shot = insert({ parent: slide, kind: "picture", name: "Orders", fill: { image: "brand:stripe.com", fit: "fill" }, box: ${box} }); ${over}; shot`,
    )
    expect(made.ok, JSON.stringify(made)).toBe(true)
    return made.result as string
  }
  const fold = () => decks.decks.get(deck)!
  const nodes = () => doom.descendantsOf(fold(), doom.slidesOf(fold())[0]!.id)
  const named = (name: string) => {
    const node = nodes().find((each) => doom.propOf(each, "name") === name)
    if (node === undefined) throw new Error(`no layer named ${name}`)
    return node
  }
  const names = (of: doom.NodeId) => doom.childrenOf(fold(), of).map((node) => doom.propOf(node, "name"))
  return { call, deck, run, insert, fold, named, names, photo, later }
}

const screen = { ok: true, width: 1200, height: 800, clear: false } as const

describe("the split operation", () => {
  it("puts a frame of named layers where the part of the screenshot that shows was, buttons inside cards and words as text", async () => {
    const { run, insert, fold, named, names, photo } = await opened()
    const slide = doom.slidesOf(fold())[0]!.id
    const order = names(slide)
    const id = await insert()
    const { result, ok } = await run(`split({ target: "${id}", words: ["Orders today", " New order "] })`)
    expect(ok).toBe(true)
    const shown = { x: expect.closeTo(0.188, 3), y: 0, w: expect.closeTo(0.624, 3), h: 1 }
    expect(photo.splits).toEqual([{ words: ["Orders today", "New order"], crop: shown }])
    expect(names(slide)).toEqual([...order, "Behind", "Orders", "Over"])
    expect(named("Orders").id).toBe(result.id)
    expect(doom.propOf(named("Orders"), "box")).toMatchObject({ x: 600, y: 300, w: 600, h: 400 })
    expect(names(result.id)).toEqual(["Card Orders today", "Words"])
    const card = named("Card Orders today")
    expect(doom.propOf(card, "box")).toMatchObject({ x: 50, y: 50, w: 300, h: 150 })
    expect(doom.propOf(card, "radius")).toBe(6)
    expect(doom.propOf(card, "stroke")).toMatchObject({ weight: 0.5, align: "inside" })
    expect(names(card.id)).toEqual(["Button New order", "Orders today", "Icon Orders today"])
    expect(doom.propOf(named("Orders today"), "text")).toMatchObject({
      chars: "Orders today",
      spans: [{ font: "Inter SemiBold", size: 12 }],
    })
    expect(doom.propOf(named("New order"), "text")?.paras).toMatchObject([{ align: "center" }])
    expect(doom.propOf(named("Icon Orders today"), "fills")).toMatchObject([
      { kind: "image", fit: "crop", crop: { x: 0, y: 0, w: 0.25, h: 0.5 } },
    ])
  })

  it("answers with each layer's id, name, colour and place, and the words nobody is sure of", async () => {
    const { run, insert, named } = await opened()
    const { result } = await run(`split({ target: "${await insert()}" })`)
    expect(result.layers[0]).toBe(`${named("Button New order").id} "Button New order" (blue, middle)`)
    expect(result.layers).toHaveLength(5)
    expect(result.unsure).toEqual([{ id: named("Words").id, reads: "Lch hn" }])
    expect(result.note).toContain("Look at the screenshot")
  })

  it("turns one unsure picture into text when it is given the line", async () => {
    const { run, insert, named, names, later } = await opened()
    const { result } = await run(`split({ target: "${await insert()}" })`)
    const words = splitScreen.find((part) => part.kind === "words")!
    const page: SplitPart = { ...splitScreen[0]!, box: { x: 0, y: 0, w: 90, h: 20 } }
    const box = { x: 0, y: 2, w: 88, h: 16 }
    const line = { ...words, id: 1, parent: 0, name: "Lịch hẹn", text: "Lịch hẹn", box, baseline: 16 }
    later.push({ ...screen, width: 90, height: 20, clear: true, layers: [page, line] })
    const fixed = await run(`split({ target: "${result.unsure[0].id}", words: "Lịch hẹn" })`)
    expect(fixed.result).toEqual({ id: named("Lịch hẹn").id })
    expect(names(result.id)).toEqual(["Card Orders today", "Lịch hẹn"])
    expect(doom.propOf(named("Lịch hẹn"), "text")?.chars).toBe("Lịch hẹn")
    expect(doom.propOf(named("Lịch hẹn"), "box")).toMatchObject({ x: 50 })
  })

  it("says when the given line does not match the picture", async () => {
    const { run, insert, later } = await opened()
    const { result } = await run(`split({ target: "${await insert()}" })`)
    const page: SplitPart = { ...splitScreen[0]!, box: { x: 0, y: 0, w: 90, h: 20 } }
    const still: SplitPart = { ...splitScreen.at(-1)!, id: 1, box: page.box }
    later.push({ ...screen, width: 90, height: 20, clear: true, layers: [page, still] })
    const answer = await run(`split({ target: "${result.unsure[0].id}", words: "Another line" })`)
    expect(answer.result.note).toContain("stays a picture")
  })

  it("keeps what the picture layer had, for the frame and for one line of text", async () => {
    const { run, insert, named, later } = await opened()
    const id = await insert()
    expect((await run(`update({ target: "${id}", opacity: 0.5, locked: true, hidden: true })`)).ok).toBe(true)
    const { result } = await run(`split({ target: "${id}" })`)
    const frame = named("Orders")
    expect([doom.propOf(frame, "opacity"), doom.propOf(frame, "locked"), doom.propOf(frame, "hidden")]).toEqual([
      0.5,
      true,
      true,
    ])
    const words = splitScreen.find((part) => part.kind === "words")!
    const page: SplitPart = { ...splitScreen[0]!, box: { x: 0, y: 0, w: 90, h: 20 } }
    const line = { ...words, id: 1, parent: 0, name: "Fixed", text: "Fixed", box: { x: 0, y: 2, w: 88, h: 16 } }
    const only = { ...screen, width: 90, height: 20, clear: true, layers: [page, line] }
    const unsure = result.unsure[0].id
    expect((await run(`update({ target: "${unsure}", opacity: 0.4 })`)).ok).toBe(true)
    later.push(only)
    const fixed = await run(`split({ target: "${unsure}", words: "Fixed" })`)
    expect(fixed.ok, JSON.stringify(fixed)).toBe(true)
    expect(doom.propOf(named("Fixed"), "opacity")).toBe(0.4)
  })

  it("keeps a turned line turned, inside a frame", async () => {
    const { run, insert, fold, named, later } = await opened()
    const { result } = await run(`split({ target: "${await insert()}" })`)
    const unsure = result.unsure[0].id
    expect((await run(`update({ target: "${unsure}", rotation: 20 })`)).ok).toBe(true)
    const words = splitScreen.find((part) => part.kind === "words")!
    const page: SplitPart = { ...splitScreen[0]!, box: { x: 0, y: 0, w: 90, h: 20 } }
    const line = { ...words, id: 1, parent: 0, name: "Fixed", text: "Fixed", box: { x: 0, y: 2, w: 88, h: 16 } }
    later.push({ ...screen, width: 90, height: 20, clear: true, layers: [page, line] })
    expect((await run(`split({ target: "${unsure}", words: "Fixed" })`)).ok).toBe(true)
    const holder = fold().nodes.get(doom.parentOf(named("Fixed"))!.id)
    expect(doom.propOf(holder!, "box")?.rotation).toBe(20)
  })

  it("holds the parts of each line of a list in a frame named after the line, where they were", async () => {
    const { run, insert, fold, named, names, later } = await opened()
    const words = splitScreen.find((part) => part.kind === "words")!
    const people = ["Ana", "Bo", "Cam"].flatMap((name, at) =>
      [name, `${String(at + 3)} shifts`].map((text, column) => ({
        ...words,
        id: 1 + at * 2 + column,
        parent: 0,
        name: text,
        text,
        box: { x: 200 + column * 400, y: 100 + at * 80, w: 100, h: 20 },
        baseline: 120 + at * 80,
      })),
    )
    later.push({ ...screen, layers: [splitScreen[0]!, ...people] })
    const { result } = await run(`split({ target: "${await insert()}" })`)
    expect(names(result.id)).toEqual(["Row Ana", "Row Bo", "Row Cam"])
    expect(names(named("Row Bo").id)).toEqual(["Bo", "4 shifts"])
    expect(result.layers).toContainEqual(expect.stringContaining('"Row Bo"'))
    const row = doom.propOf(named("Row Bo"), "box")!
    expect(row).toMatchObject({ x: 100, y: 90, w: 250, h: 10 })
    expect(doom.propOf(named("4 shifts"), "box")!.x).toBe(200)
    expect(doom.propOf(fold().nodes.get(named("Row Bo").id)!, "fills")).toBeUndefined()
  })

  it("gives the same thing the same name on a second screenshot of the page, and says what changed", async () => {
    const { run, insert, named, names, later } = await opened()
    const first = (await run(`split({ target: "${await insert()}" })`)).result.id
    const title = splitScreen.find(({ name }) => name === "Orders today")!
    const moved = splitScreen.map((part): SplitPart => {
      if (part.name === "Card Orders today" && part.kind === "shape")
        return { ...part, name: "Card Orders", fill: { kind: "flat", rgb: [20, 160, 90] } }
      if (part !== title || part.kind !== "words") return part
      return { ...part, name: "Orders sent", text: "Orders sent" }
    })
    const box = { x: 900, y: 700, w: 120, h: 20 }
    const extra = { ...title, id: 90, parent: 0, name: "New order", text: "New order", box } as SplitPart
    later.push({ ...screen, layers: [...moved, extra] })
    const button = named("Button New order").id
    expect((await run(`remove({ targets: ["${button}"] })`)).ok).toBe(true)
    const { result } = await run(`split({ target: "${await insert()}", like: "${first}" })`)
    expect(names(result.id)[0]).toBe("Card Orders today")
    const { changed, added, gone } = result.compared
    expect(changed).toEqual([
      expect.stringMatching(/"Orders today" now says "Orders sent"$/u),
      expect.stringMatching(/"Card Orders today" has another color$/u),
    ])
    expect(added.map((line: string) => line.replace(/^\S+ /u, ""))).toEqual(['"Button New order"', '"New order"'])
    expect(gone).toEqual([])
  })

  it("says what like takes", async () => {
    const { run, insert, named } = await opened()
    const id = await insert()
    const answer = await run(`split({ target: "${id}", like: "${named("Behind").id}" })`)
    expect(answer.ok).toBe(false)
    expect(JSON.stringify(answer)).toContain("the frame that an earlier split made")
  })

  it("tells two equal words apart by what holds them, and names a font it had to replace", async () => {
    const { run, insert, later } = await opened()
    const words = splitScreen.find((part) => part.kind === "words")!
    const again: SplitPart = { ...words, id: 90, parent: 0, name: `${words.name} 2`, near: true } as SplitPart
    later.push({ ...screen, layers: [...splitScreen, again] })
    const { result } = await run(`split({ target: "${await insert()}" })`)
    const lines = result.layers.filter((line: string) => line.includes(' "Orders today'))
    expect(lines.filter((line: string) => line.endsWith('in "Card Orders today")'))).toHaveLength(1)
    expect(lines).toHaveLength(2)
    expect(result.note).toContain('exactly like the one of "Orders today 2", so the nearest is used: Inter.')
  })

  it("is one step to undo", async () => {
    const { call, deck, run, insert, named, names, fold } = await opened()
    const id = await insert()
    const before = names(doom.slidesOf(fold())[0]!.id)
    const { runId } = await run(`split({ target: "${id}" })`)
    expect((await call("undo_run", { deck, runId })).ok).toBe(true)
    expect(named("Orders").id).toBe(id)
    expect(names(doom.slidesOf(fold())[0]!.id)).toEqual(before)
  })

  it.each([
    ["no parts", { ...screen, layers: splitScreen.slice(0, 1) }, "stays as it is"],
    [
      "too many parts",
      { ...screen, layers: [splitScreen[0]!, ...Array(2_000).fill(splitScreen.at(-1)!)] },
      "Crop the picture",
    ],
    [
      "words too small to be text here",
      { ...screen, layers: splitScreen.map((part) => (part.kind === "words" ? { ...part, size: 1 } : part)) },
      "Make it at least 1200 wide",
    ],
    ["no answer", { ok: false, refusal: "service", note: "Try later." }, "Try later."],
  ] as const)("keeps the screenshot when the service finds %s", async (_, answer, note) => {
    const { run, insert, named, later } = await opened()
    const id = await insert()
    later.push(answer as Answers)
    const refused = await run(`split({ target: "${id}" })`)
    expect(refused).toMatchObject({ ok: false })
    expect(JSON.stringify(refused)).toContain(note)
    expect(named("Orders").id).toBe(id)
  })

  it.each([
    ["words that are no text", `split({ target: shot, words: [4] })`, "words"],
    ["more lines than a screen has", `split({ target: shot, words: Array(401).fill("a") })`, "words"],
    ["more letters than a screen has", `split({ target: shot, words: Array(200).fill("a".repeat(41)) })`, "words"],
    ["a layer that shows no picture", `split({ target: get({ target: slide }).children.at(-3) })`, "target"],
  ])("refuses %s", async (_, script, field) => {
    const { run, insert, photo } = await opened()
    const id = await insert()
    expect(await run(`const shot = "${id}"; ${script}`)).toMatchObject({ ok: false, refusal: "field", field })
    expect(photo.splits).toEqual([])
  })
})
