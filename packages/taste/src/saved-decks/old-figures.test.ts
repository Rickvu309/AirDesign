import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { layersOf, placedFresh, rebuilt, savedDecks, slideOnly, stamp } from "./saved-decks.js"
import type { Drawn } from "./saved-decks.js"

type Row = readonly [string, number | null, number | null]

const textsOf = (drawn: Drawn) =>
  new Map(
    layersOf(drawn).flatMap(({ path, node }) => {
      const chars = doom.propOf(node, "text")?.chars
      return chars === undefined ? [] : [[path, chars] as const]
    }),
  )

function held(name: string) {
  return savedDecks().flatMap(({ file, saved }) =>
    saved.decks.flatMap((stored, index) => {
      const opened = doom.readFold(stored.fold)
      if (opened === undefined) return []
      return doom.slidesOf(opened).flatMap((slide) =>
        doom.childrenOf(opened, slide.id).flatMap((root) => {
          if (doom.propOf(root, "origin")?.block !== name) return []
          const fold = slideOnly(stored.fold, slide.id)
          return [
            {
              where: `${stamp(file)} ${stored.format} deck ${String(index + 1)}`,
              fold,
              root: fold.nodes.get(root.id)!,
            },
          ]
        }),
      )
    }),
  )
}

describe("a block saved by older code shows new figures after its data changes", () => {
  for (const name of ["gap-analysis", "target-against-actual"])
    for (const { where, fold, root } of held(name))
      it(`${name}, ${where}`, () => {
        const origin = doom.propOf(root, "origin")!
        const rows = origin.props["rows"] as readonly Row[]
        const changed = rows.map(([label, current, target]) => [label, current === null ? null : current + 3, target])
        const deck = doom.deckOf(fold)
        const room = doom.propOf(root, "box")!
        const before = placedFresh(name, origin.props, deck, room)
        const after = placedFresh(name, { ...origin.props, rows: changed }, deck, room)
        const redrawn = rebuilt(fold, root, { rows: changed })
        if (typeof before === "string" || typeof after === "string" || typeof redrawn === "string")
          throw new Error(String([before, after, redrawn].find((each) => typeof each === "string")))
        const was = textsOf(before)
        const shown = textsOf({ fold: redrawn, root: redrawn.nodes.get(root.id)! })
        const moved = [...textsOf(after)].filter(([path, words]) => was.get(path) !== words && /\d/u.test(words))
        expect(moved.length).toBeGreaterThan(0)
        expect(moved.map(([path]) => [path, shown.get(path)])).toEqual(moved)
      })
})
