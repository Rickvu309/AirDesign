import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { cloneDeck } from "./deck-clone.js"
import { startEdit, startIds } from "./doom-start.js"

const stored = "a".repeat(64)

it("asks the store only for pictures held by their hash, never a deck's old address or a path", async () => {
  const start = startEdit()
  const fills = (asset: string) => [{ kind: "image", asset, fit: "fill" }]
  const writes = [
    ...start.writes,
    { node: startIds.title, prop: "fills", value: fills("https://example.com/logo.png") },
    { node: startIds.subtitle, prop: "fills", value: fills(stored) },
    { node: startIds.slide, prop: "fills", value: fills("../../media/other") },
  ] as doom.Write[]
  const landed = doom.applyEdit(doom.emptyDoom, { ...start, writes, rev: doom.rev(1) })
  if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
  const asked: string[] = []
  const media = async (assets: readonly string[]) => {
    asked.push(...assets)
    throw new Error("asked")
  }
  await expect(
    cloneDeck(
      undefined as never,
      undefined,
      { fold: landed, media },
      { deck: "copy" as DeckId, email: "a@example.com" },
    ),
  ).rejects.toThrow("asked")
  expect(asked).toEqual([stored])
})
