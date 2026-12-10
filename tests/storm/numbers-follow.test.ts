import * as doom from "@airdesign/doom"
import { block, startRules, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { blockRoots, intentWrites } from "./blocks.js"
import { slide, start } from "./deck.js"
import { ledgerOf } from "./ledger.js"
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
  expect(numbersOff(fold, ledgerOf())).toEqual({ typed: 0, relinked: 0 })
  const stale = landed(fold, "stale", [retyped("410")])
  expect(numbersOff(stale, ledgerOf()).off).toMatch(/Value: South prints "410" for 300/)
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
  expect(numbersOff(kept.after, ledgerOf())).toEqual({ typed: 1, relinked: 0 })
})

it("counts a typed label that still says its data", () => {
  const { fold, label, retyped } = placedBar()
  const write = retyped("about 410")
  const ledger = ledgerOf()
  ledger.hand.set("typed", [{ node: label, prop: "text", value: write.value }])
  expect(numbersOff(landed(fold, "typed", [write]), ledger)).toEqual({ typed: 1, relinked: 0 })
})

it("leaves out a chart an undo linked again, a known failure: an undo over a newer data change links the old data under the new drawing", () => {
  const { fold, retyped } = placedBar()
  const stale = landed(fold, "stale", [retyped("410")])
  const [root] = blockRoots(stale)
  const ledger = ledgerOf()
  ledger.landings.push({
    once: "undo",
    rev: stale.rev,
    kind: "undo",
    written: new Set([`${root!}/origin`]),
    hand: new Set(),
    detached: new Set(),
  })
  expect(numbersOff(stale, ledger)).toEqual({ typed: 0, relinked: 1 })
})
