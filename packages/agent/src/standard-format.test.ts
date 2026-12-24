import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { newDeckTheme, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

it("lays a chart out on the 4:3 format's margin and body in a 1440 by 1080 deck", async () => {
  const start = () =>
    doom.doomFromTree({ theme: testTheme, size: { w: 1440, h: 1080 }, slides: [{ children: [] }] }).doom
  const decks = memoryDecks(start)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }) }
  let minted = 0
  const session: Session = { agent: "aira", mint: () => `f${String((minted += 1))}` }
  const run = async (code: string, deck?: string) =>
    (await callTool("airdesign_execute", { script: code, ...(deck === undefined ? {} : { deck }) }, session, host))
      .fields as {
      readonly deck: string
      readonly result: unknown
    }
  const { deck } = await run('createDeck({ style: "clinical" })')
  const read = await run(
    'const v = variables({}); [v["layout.slide.w"], v["layout.margin.side"], v["layout.region.body.w"], v["layout.grid.columns"]]',
    deck,
  )
  expect(read.result).toEqual([1440, 96, 1248, 8])

  const slide = (await run('insert({ kind: "slide" })', deck)).result as string
  await run(`insert({ kind: "block", block: "column", parent: ${JSON.stringify(slide)} })`, deck)
  const fold = decks.decks.get(deck as never)!
  const chart = [...fold.nodes.values()].find((node) => node.name === "Column chart")!
  const v = variablesOf(newDeckTheme, { w: 1440, h: 1080, product: "deck" })
  expect(doom.propOf(chart, "box")).toMatchObject({
    x: 96,
    y: v["layout.region.body.y"],
    w: 1248,
    h: v["layout.region.body.h"],
  })
})
