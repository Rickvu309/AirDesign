import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { card, deckNode, start } from "./deck.js"
import { themeOf } from "./blocks.js"
import { followsLook } from "./landing.js"

it("excuses an undo that leaves a bound field at its variable's value under the deck's look, and no other value", () => {
  const theme = themeOf("consulting")
  const size = { w: 1920, h: 1080, product: "deck" as const }
  const value = variablesOf(theme, size)["radius.card"] as number
  const fold = (radius: number, bound: boolean) => {
    const next = doom.applyEdit(doom.emptyDoom, {
      ...start,
      writes: [
        ...start.writes.filter(
          (write) => !(write.node === deckNode && (write.prop === "theme" || write.prop === "size")),
        ),
        { node: deckNode, prop: "theme", value: theme },
        ...doom.sizeWrites(deckNode, size),
        { node: card, prop: "radius", value: radius },
        ...(bound ? [{ node: card, prop: "bound" as const, value: { radius: "radius.card" } }] : []),
      ],
      rev: doom.rev(1),
    })
    if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
    return next
  }
  const missed = { node: card, field: "radius", detail: "radius" }
  expect(followsLook(fold(value, true), missed)).toBe(true)
  expect(followsLook(fold(value + 12, true), missed)).toBe(false)
  expect(followsLook(fold(value, false), missed)).toBe(false)
})
