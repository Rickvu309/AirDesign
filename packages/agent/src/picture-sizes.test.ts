import { storedPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { embeddedPngArt, testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const stored = "c".repeat(64)
const planted = ["https://example.com/one.png", "https://example.com/two.png", "brand:example.com"]

function plantedDeck(): doom.Doom {
  const { doom: start } = doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] })
  const [slide] = doom.slidesOf(start)
  let key: doom.OrderKey | null = null
  const writes = [...planted, stored, embeddedPngArt].flatMap((asset, at): doom.Write[] => {
    const node = doom.nodeId(`p:${String(at + 1)}`)
    key = doom.orderKeyBetween(key, null)
    return [
      { node, prop: "type", value: "shape" },
      { node, prop: "parent", value: { id: slide!.id, at: key } },
      { node, prop: "box", value: { x: 100 * at, y: 0, w: 80, h: 80, rotation: 0, flipH: false, flipV: false } },
      { node, prop: "fills", value: [{ kind: "image", asset, fit: "fill" }] },
    ]
  })
  const landed = doom.applyEdit(start, {
    once: "plant",
    author: { kind: "person", id: "test" },
    writes,
    rev: doom.rev(Number(start.rev) + 1),
  })
  if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
  return landed
}

it("sizes only stored pictures, so a deck holding web addresses or brands makes an agent's read fetch nothing", async () => {
  const asked: string[] = []
  const decks = memoryDecks(() => plantedDeck(), new Map([["planted", plantedDeck()]]))
  const host: DeckHost = {
    ...decks,
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
    images: async (_deck, names) => {
      asked.push(...names)
      return new Map(
        names.map((name) => [name, { ok: true, asset: storedPicture(name), width: 800, height: 800 }] as const),
      )
    },
  }
  const session: Session = { agent: "aira", mint: () => "m1", once: "read" }
  const { fields } = await callTool("airdesign_execute", { script: "get()", deck: "planted" }, session, host)
  expect(fields).toMatchObject({ result: expect.anything() })
  expect(JSON.stringify(fields)).not.toContain(embeddedPngArt)
  expect(asked).toEqual([stored])
})
