import { storedPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import type { NamedImage } from "./named-image.js"
import { memoryDecks } from "./testing/memory-decks.js"

const harbour = "https://images.example.com/harbour.jpg"
const fetched = storedPicture("a".repeat(64))
const kept = storedPicture("b".repeat(64))
const unknown = "c".repeat(64)

const answers: Readonly<Record<string, NamedImage>> = {
  [harbour]: { ok: true, asset: fetched, width: 1800, height: 1350 },
  [kept]: { ok: true, asset: kept, width: 1600, height: 1200 },
  [unknown]: { ok: false, refusal: "absent" },
  "https://images.example.com/slow.jpg": { ok: false, refusal: "timeout" },
}

function agent() {
  const decks = memoryDecks(
    () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] }).doom,
  )
  const asked: string[][] = []
  const host: DeckHost = {
    ...decks,
    images: async (_deck, names) => {
      asked.push([...names])
      return new Map(names.map((name) => [name, answers[name] ?? { ok: false, refusal: "unreachable" }]))
    },
  }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `m${String((minted += 1))}` }
  const execute = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const { ok, fields } = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return { ok, fields: fields as Record<string, any> }
  }
  return { execute, asked, decks }
}

const fillsUnder = (fold: doom.Doom, root: doom.NodeId) =>
  doom
    .descendantsOf(fold, root)
    .flatMap((node) => doom.propOf(node, "fills") ?? [])
    .flatMap((paint) => (paint.kind === "image" ? [paint.asset] : []))

describe("a picture an agent gives a block", () => {
  it("is fetched from its https address and stored, so the block keeps and paints the stored asset", async () => {
    const by = agent()
    const made = await by.execute("createDeck()")
    const { deck, slides } = made.fields as { deck: string; slides: string[] }
    const placed = await by.execute(
      `insert({ kind: "block", block: "picture-with-caption", parent: "${slides[0]}", picture: "${harbour}" })`,
      deck,
    )
    expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
    expect(by.asked).toEqual([[harbour]])
    const fold = by.decks.decks.get(deck as never)!
    const root = placed.fields.result as doom.NodeId
    expect(doom.propOf(fold.nodes.get(root), "origin")?.props).toMatchObject({ picture: fetched })
    expect(fillsUnder(fold, root)).toEqual([fetched])
  })

  it("takes a picture already in the deck by its asset hash, and a new one through update", async () => {
    const by = agent()
    const { deck, slides } = (await by.execute("createDeck()")).fields as { deck: string; slides: string[] }
    const placed = await by.execute(
      `insert({ kind: "block", block: "picture-with-caption", parent: "${slides[0]}", picture: "${kept}" })`,
      deck,
    )
    expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
    const root = placed.fields.result as doom.NodeId
    const changed = await by.execute(`update({ target: "${root}", props: { picture: "${harbour}" } })`, deck)
    expect(changed.ok, JSON.stringify(changed.fields)).toBe(true)
    const fold = by.decks.decks.get(deck as never)!
    expect(doom.propOf(fold.nodes.get(root), "origin")?.props).toMatchObject({ picture: fetched })
    expect(fillsUnder(fold, root)).toEqual([fetched])
  })

  it("refuses a picture that could not be fetched or is not in the deck, naming the field and why", async () => {
    const by = agent()
    const { deck, slides } = (await by.execute("createDeck()")).fields as { deck: string; slides: string[] }
    const place = (picture: string) =>
      by.execute(
        `insert({ kind: "block", block: "picture-with-caption", parent: "${slides[0]}", picture: "${picture}" })`,
        deck,
      )
    expect((await place("https://images.example.com/slow.jpg")).fields).toMatchObject({
      field: "picture",
      note: expect.stringContaining("did not send the file within 10 seconds"),
    })
    expect((await place(unknown)).fields).toMatchObject({
      field: "picture",
      note: expect.stringContaining("this deck holds no picture with that hash"),
    })
    expect((await place("harbour.jpg")).fields).toMatchObject({
      field: "picture",
      note: expect.stringContaining(
        "is not an https address, brand:<name or domain>, or an image hash from this deck or uploadLink()",
      ),
    })
    expect(doom.childrenOf(by.decks.decks.get(deck as never)!, slides[0] as doom.NodeId)).toEqual([])
  })

  it("fetches every tile's picture once, keeps a tile without one, and names the tile of a picture it could not use", async () => {
    const by = agent()
    const { deck, slides } = (await by.execute("createDeck()")).fields as { deck: string; slides: string[] }
    const grid = (tiles: object) =>
      by.execute(
        `insert({ kind: "block", block: "picture-grid", parent: "${slides[0]}", tiles: ${JSON.stringify(tiles)} })`,
        deck,
      )
    const placed = await grid([
      { picture: harbour, label: "Quay" },
      { picture: kept, label: "Yard" },
      { label: "Gate" },
      { picture: harbour, label: "Berth" },
    ])
    expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
    expect(by.asked).toEqual([[harbour, kept]])
    const fold = by.decks.decks.get(deck as never)!
    const root = placed.fields.result as doom.NodeId
    expect(doom.propOf(fold.nodes.get(root), "origin")?.props).toMatchObject({
      tiles: [
        { picture: fetched, label: "Quay" },
        { picture: kept, label: "Yard" },
        { label: "Gate" },
        { picture: fetched, label: "Berth" },
      ],
    })
    expect(fillsUnder(fold, root)).toEqual([fetched, kept, fetched])
    expect(
      (await grid([{ label: "Quay" }, { label: "Yard" }, { picture: unknown, label: "Gate" }])).fields,
    ).toMatchObject({
      field: "tiles.2.picture",
      note: expect.stringContaining("this deck holds no picture with that hash"),
    })
  })

  it("counts only the addresses it must fetch toward a call's limit, so a wall of stored logos lands in one call", async () => {
    const by = agent()
    const { deck, slides } = (await by.execute("createDeck()")).fields as { deck: string; slides: string[] }
    const wall = (logos: object) =>
      by.execute(
        `insert({ kind: "block", block: "logo-wall", parent: "${slides[0]}", logos: ${JSON.stringify(logos)} })`,
        deck,
      )
    const stored = Array.from({ length: 12 }, (_, at) => ({
      company: `Firm ${String(at + 1)}`,
      picture: kept,
      ratio: "3",
    }))
    const placed = await wall([...stored, { company: "Harbour", picture: harbour, ratio: "1.3" }])
    expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
    expect(by.asked.at(-1)).toEqual([kept, harbour])
    const fresh = Array.from({ length: 11 }, (_, at) => ({
      company: `New ${String(at + 1)}`,
      picture: `https://images.example.com/logo-${String(at + 1)}.png`,
      ratio: "3",
    }))
    expect((await wall(fresh)).fields).toMatchObject({ refusal: "limit", note: expect.stringContaining("at most 10") })
  })
})
