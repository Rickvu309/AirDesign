import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { blocks, formats, variablesOf } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { agent } from "./testing/block-size.js"

const estimate = doom.measureWith({})

describe("a share where one player dwarfs the rest, at the block's minimum box", () => {
  const shares = [
    ["Hello", 58],
    ["Marley", 14],
    ["Gousto", 13],
    ["Koch", 9],
    ["Other", 6],
  ] as const
  for (const { name: format, size } of formats)
    for (const [block, mark, length] of [
      ["bar", "Bar", "w"],
      ["column", "Column", "h"],
    ] as const)
      it(`${block}, ${format}: every mark in proportion, every label clear`, async () => {
        const by = agent(size)
        const created = await by.execute(`createDeck(${JSON.stringify({ format, style: "house" })})`)
        const { deck, slides } = created.fields as { deck: string; slides: string[] }
        const { minimum } = blocks(variablesOf(testTheme, size)).find(({ name }) => name === block)!
        const answer = await by.execute(
          `insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: { x: 0, y: 0, ...${JSON.stringify(minimum)} }, rows: ${JSON.stringify(shares)}, suffix: "%" })`,
          deck,
        )
        expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
        expect(answer.fields.problems ?? []).toEqual([])
        const fold = by.decks.get(deck as never)!
        const boxes = doom.solveLayout(fold, slides[0] as doom.NodeId, estimate)
        const named = new Map(
          [...fold.nodes.values()].map((node) => [doom.propOf(node, "name"), boxes.get(node.id)!] as const),
        )
        const top = named.get(`${mark}: Hello`)![length]
        shares.forEach(([name, value]) => {
          expect(named.has(`Axis break: ${name}`)).toBe(false)
          expect(named.get(`${mark}: ${name}`)![length]).toBeCloseTo((top * value) / 58)
        })
      })
})
