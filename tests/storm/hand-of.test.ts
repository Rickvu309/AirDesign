import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { card, start } from "./deck.js"
import { handOf } from "./rules.js"

const first = doom.applyEdit(doom.emptyDoom, { ...start, rev: doom.rev(1) })
if (doom.isRefusal(first)) throw new Error("the start deck was refused")

it("takes a move to a new place in the same frame as a person setting where the layer sits", () => {
  const was = doom.parentOf(first.nodes.get(card))!
  const ahead = { ...was, at: doom.orderKeyBetween(was.at, null) }
  expect(handOf(first, { node: card, prop: "parent", value: was })).toBeUndefined()
  expect(handOf(first, { node: card, prop: "parent", value: ahead })).toEqual({
    node: card,
    prop: "parent",
    value: ahead,
  })
})
