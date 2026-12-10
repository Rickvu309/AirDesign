import { storedPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const small = "a".repeat(64)
const large = "b".repeat(64)
const sizes: Readonly<Record<string, { readonly width: number; readonly height: number }>> = {
  [small]: { width: 320, height: 240 },
  [large]: { width: 2400, height: 1800 },
}

function agent() {
  const decks = memoryDecks(
    () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] }).doom,
  )
  const host: DeckHost = {
    ...decks,
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
    images: async (_deck, names) =>
      new Map(
        names.map(
          (name) =>
            [
              name,
              sizes[name] === undefined
                ? { ok: false, refusal: "absent" }
                : { ok: true, asset: storedPicture(name), ...sizes[name] },
            ] as const,
        ),
      ),
  }
  let calls = 0
  let minted = 0
  const session: Session = { agent: "aira", mint: () => `m${String((minted += 1))}` }
  return async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const { fields } = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return fields as Record<string, any>
  }
}

const codes = (problems: readonly { readonly code: string }[]) => problems.map(({ code }) => code)

describe("what an agent reads about a block's picture", () => {
  it("names a picture slot left empty, and leaves it alone once it holds a sharp picture", async () => {
    const execute = agent()
    const { deck, slides } = await execute("createDeck()")
    const empty = await execute(
      `insert({ kind: "block", block: "picture-with-caption", parent: "${slides[0]}" })`,
      deck,
    )
    expect(empty.problems).toEqual([
      { code: "missing-image", node: expect.any(String), note: expect.stringContaining("holds none") },
    ])
    const filled = await execute(`update({ target: "${empty.result}", props: { picture: "${large}" } })`, deck)
    expect(codes(filled.problems)).toEqual([])
  })

  it("names a picture drawn far past its own pixels, by how far", async () => {
    const execute = agent()
    const { deck, slides } = await execute("createDeck()")
    const placed = await execute(
      `insert({ kind: "block", block: "picture-with-caption", parent: "${slides[0]}", picture: "${small}" })`,
      deck,
    )
    expect(placed.problems).toEqual([
      expect.objectContaining({ code: "low-resolution", max: 1.25, note: expect.stringContaining("larger picture") }),
    ])
    expect(placed.problems[0].scale).toBeGreaterThan(1.25)
  })
})
