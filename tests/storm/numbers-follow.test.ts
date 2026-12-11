import * as doom from "@airdesign/doom"
import { block, startRules, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { intentWrites } from "./blocks.js"
import { slide, start } from "./deck.js"
import { numbersOff } from "./numbers-follow.js"

function landed(fold: doom.Doom, once: string, writes: readonly doom.Write[]): doom.Doom {
  const next = doom.applyEdit(fold, {
    once,
    author: { kind: "person", id: "numbers" },
    writes: writes.map((write) => {
      const base = fold.revs.get(write.node)?.get(write.prop)
      return base === undefined ? write : { ...write, base }
    }),
    rev: doom.rev(fold.rev + 1),
  })
  if (doom.isRefusal(next)) throw new Error(`${once} was refused: ${next.refused}`)
  return next
}

function placedBar() {
  const first = landed(doom.emptyDoom, start.once, start.writes)
  const { theme, size } = doom.deckOf(first)
  const piece = block(
    "bar",
    {
      rows: [
        ["North", 337],
        ["South", 300],
      ],
    },
    { theme, size },
  )
  let minted = 0
  const writes = intentWrites(first, { op: "paste", parent: slide, piece, box: { x: 0, y: 0 } }, () =>
    doom.nodeId(`n:${String((minted += 1))}`),
  )!
  const fold = landed(first, "place", writes)
  const label = [...fold.nodes.values()].find((node) => doom.propOf(node, "name") === "Value: South")!
  const retyped = (chars: string): doom.Write => ({
    node: label.id,
    prop: "text",
    value: { ...doom.propOf(label, "text")!, chars },
  })
  return { fold, label: label.id, retyped }
}

it("names a linked chart's label that prints a number its data no longer says", () => {
  const { fold, retyped } = placedBar()
  expect(numbersOff(fold)).toEqual({ typed: 0 })
  const stale = landed(fold, "stale", [retyped("410")])
  expect(numbersOff(stale).off).toMatch(/Value: South prints "410" for 300/)
})

it("leaves a label a person typed to the stale-number finding, which names it", () => {
  const { fold, label, retyped } = placedBar()
  const kept = doom.land(fold, [retyped("410")], {
    author: { kind: "person", id: "numbers" },
    once: "kept",
    measure: doom.measureWith({}),
    starts: startRules,
    variables: variablesOf,
  })
  if (doom.isRefusal(kept)) throw new Error(JSON.stringify(kept))
  expect(Object.keys(doom.propOf(kept.after.nodes.get(label), "hand") ?? {})).toContain("text.chars")
  expect(numbersOff(kept.after)).toEqual({ typed: 1 })
})

it("holds a label to its data again once an undo takes its typed words and their mark back", () => {
  const { fold, retyped } = placedBar()
  const by = {
    author: { kind: "person", id: "numbers" },
    measure: doom.measureWith({}),
    starts: startRules,
    variables: variablesOf,
  } as const
  const typed = doom.land(fold, [retyped("about 300")], { ...by, once: "typed" })
  if (doom.isRefusal(typed)) throw new Error(JSON.stringify(typed))
  expect(numbersOff(typed.after)).toEqual({ typed: 1 })
  const back = doom.undo(
    typed.after,
    { step: { ...typed.edit, rev: typed.after.rev }, before: fold },
    { ...by, once: "back", owned: new Set() },
  )
  if (doom.isRefusal(back)) throw new Error(JSON.stringify(back))
  expect(numbersOff(back.after)).toEqual({ typed: 0 })
  expect(numbersOff(landed(back.after, "old", [retyped("410")])).off).toMatch(/Value: South prints "410" for 300/)
})
