import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { brandImages } from "./testing/brand-logos.js"
import { memoryDecks, started } from "./testing/memory-decks.js"
import { photoStandIn } from "./testing/photo-stand-in.js"

const original = "10".repeat(32)
const box = { x: 600, y: 300, w: 600, h: 400 }
const insertion = (more = "") =>
  `insert({ parent: slide, kind: "picture", name: "Mug", fill: { image: "brand:stripe.com" }, box: ${JSON.stringify(box)}${more} })`

async function opened(extra: Partial<DeckHost> = {}) {
  const decks = memoryDecks(started)
  const photo = photoStandIn()
  const host: DeckHost = {
    ...decks,
    images: brandImages,
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
    photo,
    ...extra,
  }
  let calls = 0
  const session: Session = { agent: "photo", mint: () => `minted${String(calls)}` }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(`airdesign_${name}`, args, session, host)
    return answer.fields as Record<string, any>
  }
  const deck = (await call("execute", { script: "createDeck()" })).deck as DeckId
  const run = (script: string) => call("execute", { deck, script: `const slide = get().slides[0]\n${script}` })
  const nodes = () => {
    const fold = decks.decks.get(deck)!
    return doom.descendantsOf(fold, doom.slidesOf(fold)[0]!.id)
  }
  const named = (name: string) => nodes().find((node) => doom.propOf(node, "name") === name)
  const asset = (name: string) =>
    (doom.propOf(named(name)!, "fills") ?? []).flatMap((paint) => (paint.kind === "image" ? [paint.asset] : []))[0]
  const accent = () => doom.channels(doom.deckOf(decks.decks.get(deck)!).theme.colors.accent1)
  return { accent, call, deck, run, nodes, named, asset, photo }
}

describe("the photo operation", () => {
  it("merges each edit into the ones before, shows them in get, and goes back to the original", async () => {
    const { run, asset, named } = await opened()
    const { result: id } = await run(insertion())
    const lit = await run(`photo({ target: "${id}", light: "auto", straighten: 2 })`)
    expect(lit.result).toEqual({ id, photo: { light: "auto", straighten: 2 } })
    expect(asset("Mug")).not.toBe(original)
    const cut = await run(`photo({ target: "${id}", cutOut: true, straighten: 0 })`)
    expect(cut.result.photo).toEqual({ light: "auto", cutOut: {} })
    const read = await run(`get({ target: "${id}" }).nodes[0].photo`)
    expect(read.result).toEqual({ light: "auto", cutOut: {} })
    const before = doom.propOf(named("Mug")!, "box")
    await run(`photo({ target: "${id}", original: true })`)
    expect(asset("Mug")).toBe(original)
    expect(doom.propOf(named("Mug")!, "box")).toEqual(before)
  })

  it("adds each erased mark to the earlier ones until told to drop them", async () => {
    const { run } = await opened()
    const { result: id } = await run(insertion())
    const mark = (x: number) => `{ box: { x: ${String(x)}, y: 0, w: 0.1, h: 0.1 } }`
    await run(`photo({ target: "${id}", erase: ${mark(0.1)} })`)
    const both = await run(`photo({ target: "${id}", erase: [${mark(0.5)}] })`)
    expect(both.result.photo.erase).toHaveLength(2)
    expect((await run(`photo({ target: "${id}", light: "auto", erase: false })`)).result.photo).toEqual({
      light: "auto",
    })
  })

  it("lays one shadow layer named after the picture right under it, and redraws it in place", async () => {
    const { run, nodes, named, photo } = await opened()
    const { result: id } = await run(insertion())
    await run(`photo({ target: "${id}", cutOut: true, shadow: "left" })`)
    await run(`photo({ target: "${id}", shadow: { light: "right", strength: 0.6 } })`)
    const names = nodes().map((node) => doom.propOf(node, "name"))
    expect(names.filter((name) => name === "Mug shadow")).toHaveLength(1)
    expect(names.indexOf("Mug")).toBe(names.indexOf("Mug shadow") + 1)
    expect(photo.shades.map(({ side, strength }) => [side, strength])).toEqual([
      ["left", 1],
      ["right", 0.6],
    ])
    expect(doom.propOf(named("Mug shadow")!, "box")).toMatchObject({ x: 660, y: 500, w: 720, h: 240 })
    await run(`photo({ target: "${id}", shadow: false })`)
    expect(named("Mug shadow")).toBeUndefined()
  })

  it("keeps the shadow under a mirrored and turned picture, with the light on the side asked for", async () => {
    const { run, named, photo } = await opened()
    const { result: id } = await run(insertion(', flip: "h"'))
    await run(`photo({ target: "${id}", cutOut: true, shadow: "left" })`)
    expect(photo.shades[0]!.side).toBe("right")
    expect(doom.propOf(named("Mug shadow")!, "box")).toMatchObject({ x: 420, w: 720, flipH: true })
    await run(`update({ target: "${id}", flip: "none", rotation: 90 })\nphoto({ target: "${id}", shadow: "left" })`)
    expect(doom.propOf(named("Mug shadow")!, "box")).toMatchObject({ x: 420, y: 500, rotation: 90 })
  })

  it("colors the shadow from what the picture stands on", async () => {
    const { run, photo, accent } = await opened()
    const { result: id } = await run(
      `insert({ parent: slide, kind: "shape", fill: "accent1", box: { x: 0, y: 500, w: 1920, h: 580 } })\n${insertion()}`,
    )
    await run(`photo({ target: "${id}", cutOut: true, shadow: "left" })`)
    expect(photo.shades[0]!.ground.map((value) => Math.round(value * 255))).toEqual([...accent()])
  })

  it("still finds the picture by the frame around it once a shadow lies beside it", async () => {
    const { run, asset, named } = await opened()
    const { result: card } = await run(
      `const card = insert({ parent: slide, kind: "frame", name: "Card", box: { x: 600, y: 300, w: 700, h: 500 } })
insert({ parent: card, kind: "picture", name: "Mug", fill: { image: "brand:stripe.com" }, box: { x: 40, y: 40, w: 600, h: 400 } })
card`,
    )
    await run(`photo({ target: "${card}", cutOut: true, shadow: "left" })`)
    expect(named("Mug shadow")).toBeDefined()
    const lit = await run(`photo({ target: "${card}", light: "auto" })`)
    expect(lit.result?.photo).toEqual({ cutOut: {}, light: "auto" })
    await run(`photo({ target: "${card}", original: true })`)
    expect(asset("Mug")).toBe(original)
    expect(named("Mug shadow")).toBeUndefined()
  })

  it("takes the shadow away with the original even when the photo was see-through from the start", async () => {
    const { run, named } = await opened()
    const { result: id } = await run(insertion())
    await run(`photo({ target: "${id}", shadow: "left" })`)
    expect(named("Mug shadow")).toBeDefined()
    await run(`photo({ target: "${id}", original: true })`)
    expect(named("Mug shadow")).toBeUndefined()
  })

  it("takes the picture back with the run", async () => {
    const { run, call, deck, asset, named } = await opened()
    const { result: id } = await run(insertion())
    const { runId } = await run(`photo({ target: "${id}", cutOut: true, shadow: "left" })`)
    expect((await call("undo_run", { deck, runId })).ok).toBe(true)
    expect(asset("Mug")).toBe(original)
    expect(named("Mug shadow")).toBeUndefined()
  })

  it.each([
    ['photo({ target: "ID" })', "Give at least one of"],
    ['photo({ target: "ID", original: true, light: "auto" })', "original: true alone"],
    ['photo({ target: "ID", straighten: 40 })', "Degrees from -15 to 15"],
    ['photo({ target: "ID", shadow: "below" })', '"left", "right" or "above"'],
    ['photo({ target: `${slide}.title`, light: "auto" })', "shows no single picture"],
  ])("refuses %s in plain words", async (script, words) => {
    const { run } = await opened()
    const { result: id } = await run(insertion())
    const answer = await run(script.replace("ID", id))
    expect(answer.ok).toBe(false)
    expect(answer.note).toContain(words)
  })

  it("lands nothing and passes on the reason when a part is not available", async () => {
    const stand = photoStandIn()
    const { run, asset } = await opened({
      photo: { ...stand, bake: async () => ({ ok: false, refusal: "service", note: "Cutting out is not available." }) },
    })
    const { result: id } = await run(insertion())
    const answer = await run(`photo({ target: "${id}", cutOut: true })`)
    expect(answer).toMatchObject({ ok: false, refusal: "service", field: "cutOut" })
    expect(answer.note).toContain("Cutting out is not available.")
    expect(asset("Mug")).toBe(original)
  })
})
