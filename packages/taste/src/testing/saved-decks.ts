import { readFileSync } from "node:fs"
import path from "node:path"
import * as doom from "@airdesign/doom"
import { variablesOf } from "../index.js"
import { describe, expect, it } from "vitest"

import {
  type Deck,
  type Drawn,
  measure,
  placedFresh,
  rebuilt,
  restyled,
  restyledTo,
  sameDrawing,
  savedDecks,
  shows,
  slideOnly,
  stamp,
  textFeeds,
  withLeaf,
  wordsFor,
} from "../saved-decks/saved-decks.js"
import { type Kind, changeFindings, kinds, switchFindings } from "../saved-decks/judge.js"

const expected: Readonly<Record<string, readonly string[]>> = JSON.parse(
  readFileSync(path.join(import.meta.dirname, "../saved-decks/expected-faults.json"), "utf8"),
)

const once = <T>(make: () => T): (() => T) => {
  let made: { readonly value: T } | undefined
  return () => (made ??= { value: make() }).value
}

export const corpus = savedDecks().flatMap(({ file, saved }) =>
  saved.decks.map((stored, index) => ({
    file,
    stored,
    label: `${stamp(file)} ${stored.format} deck ${String(index + 1)}`,
  })),
)
type Saved = (typeof corpus)[number]

const firstOfEachDate = (deck: Saved) =>
  corpus.find(({ file, stored }) => file === deck.file && stored.format === "wide") === deck

export const sample = corpus.filter(firstOfEachDate)
export const rest = corpus.filter((deck) => !firstOfEachDate(deck))

const caseKey = (question: string, block: string, deck: Saved) =>
  `${question}: ${block}, saved ${stamp(deck.file)}, ${deck.stored.format}`

function judged(key: string, found: readonly string[]) {
  expect(found, `${key} (listed findings live in packages/taste/src/saved-decks/expected-faults.json)`).toEqual(
    expected[key] ?? [],
  )
}

export function testExpectedFaults() {
  it("lists only cases the corpus holds, each finding under a known kind", () => {
    const held = new Set(
      corpus.flatMap((deck) => {
        const nodes = Object.values(
          (deck.stored.fold as { readonly nodes: Readonly<Record<string, { readonly origin?: { block: string } }>> })
            .nodes,
        )
        return nodes.flatMap(({ origin }) =>
          origin === undefined
            ? []
            : [caseKey("data change", origin.block, deck), caseKey("style switch", origin.block, deck)],
        )
      }),
    )
    expect(Object.keys(expected).filter((key) => !held.has(key))).toEqual([])
    expect(
      Object.values(expected)
        .flat()
        .filter((each) => !Object.hasOwn(kinds, each.split(": ")[0]! as Kind)),
    ).toEqual([])
  })
}

export function testSavedDecks(decks: readonly Saved[]) {
  for (const deck of decks) {
    const opened = doom.readFold(deck.stored.fold)
    describe(deck.label, () => {
      it("opens: today's code reads the deck, paints every slide and saves back exactly what storage holds", () => {
        expect(opened, `${deck.label} would not open`).toBeDefined()
        expect(doom.foldToJson(opened!)).toEqual(deck.stored.fold)
        for (const slide of doom.slidesOf(opened!))
          expect(doom.resolveSlide(opened!, slide.id, measure)).not.toEqual([])
      })
      if (opened === undefined) return
      const look = doom.deckOf(opened)
      const styled: Deck = { theme: restyledTo.theme, size: look.size }
      const variables = variablesOf(styled.theme, styled.size)
      const switched = once(() => restyled(opened, restyledTo.theme))
      const roots = doom
        .slidesOf(opened)
        .flatMap((slide) =>
          doom.childrenOf(opened, slide.id).flatMap((node) => (doom.propOf(node, "origin") ? [{ slide, node }] : [])),
        )
      for (const { slide, node: root } of roots) {
        const origin = doom.propOf(root, "origin")!
        const { w, h } = doom.propOf(root, "box")!
        const room = { w, h }
        const saved: Drawn = { fold: opened, root }
        const alone = once(() => slideOnly(deck.stored.fold, slide.id))

        const change = caseKey("data change", origin.block, deck)
        it(change, ({ task }) => {
          const today = placedFresh(origin.block, origin.props, look, room)
          if (typeof today === "string") {
            Object.assign(task.meta, { savedDeck: { judged: true, older: true } })
            return judged(change, [`refused rebuild: ${today}`])
          }
          const before: Drawn = { fold: alone(), root: alone().nodes.get(root.id)! }
          const older = !sameDrawing(before, today)
          for (const feed of textFeeds(before, today, origin.props)) {
            const [top, ...inside] = feed.path
            const words = wordsFor(feed.words)
            const asked = { [top!]: withLeaf((origin.props as Readonly<Record<string, unknown>>)[top!], inside, words) }
            const todayAfter = placedFresh(origin.block, { ...origin.props, ...asked }, look, room)
            if (typeof todayAfter === "string" || !shows(todayAfter, words)) continue
            const after = rebuilt(before.fold, before.root, asked)
            Object.assign(task.meta, { savedDeck: { judged: true, older } })
            if (typeof after === "string") return judged(change, [`refused rebuild: ${after}`])
            return judged(
              change,
              changeFindings({
                before,
                after: { fold: after, root: after.nodes.get(root.id)! },
                todayBefore: today,
                todayAfter,
                fed: feed.layer.node.id,
                words,
              }),
            )
          }
          Object.assign(task.meta, { savedDeck: { judged: false, older } })
          return judged(change, [])
        })

        const switching = caseKey("style switch", origin.block, deck)
        it(switching, () => {
          const after = switched()
          judged(
            switching,
            switchFindings(
              saved,
              { fold: after, root: after.nodes.get(root.id)! },
              () => {
                const fresh = placedFresh(origin.block, origin.props, styled, room)
                return typeof fresh === "string" ? undefined : fresh
              },
              variables,
            ),
          )
        })
      }
    })
  }
}
