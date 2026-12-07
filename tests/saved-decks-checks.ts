import * as doom from "@airdesign/doom"
import { beforeAll, describe, expect, it } from "vitest"

import expected from "./fixtures/saved-decks/expected-faults.json" with { type: "json" }
import {
  type Deck,
  apart,
  canon,
  differences,
  drawnOrRefused,
  measure,
  oldFills,
  once,
  paintOf,
  placedFresh,
  rebuilt,
  restyled,
  restyledTo,
  savedDecks,
  shownWords,
  stamp,
  textFeeds,
  withLeaf,
  wordsFor,
} from "./saved-decks.js"

export const checks = [
  "rebuilds from its saved props",
  "restyles like a fresh placement",
  "shows new words",
  "keeps no old fill",
] as const
type Check = (typeof checks)[number]

const reasons: Readonly<Record<string, string>> = expected.reasons
const reasonOf = new Map(
  Object.entries(expected.faults as Readonly<Record<string, readonly string[]>>).flatMap(([reason, cases]) =>
    cases.map((each) => [each, reason] as const),
  ),
)

const expectedReason = (check: Check, key: string, format: string) =>
  reasonOf.get(`${check}: ${key}, ${format}`) ?? reasonOf.get(`${check}: ${key}`)

function caseOf(check: Check, key: string, format: string, run: () => readonly string[]) {
  const reason = expectedReason(check, key, format)
  const named = `${check}: ${key}, ${format}`
  if (reason === undefined)
    it(named, () => {
      expect(run(), named).toEqual([])
    })
  else
    it.fails(`${named}, expected to fail: ${reasons[reason] ?? reason}`, () => {
      expect(run(), named).toEqual([])
    })
}

const corpus = savedDecks().flatMap(({ file, saved }) =>
  saved.decks.map((stored, index) => ({
    file,
    stored,
    label: `${stamp(file)} ${stored.format} deck ${String(index + 1)}`,
  })),
)

export function testExpectedFaults() {
  it("lists as expected failures only cases the corpus holds", () => {
    const held = new Set(
      corpus.flatMap(({ file, stored }) =>
        Object.values(
          (
            stored.fold as {
              readonly nodes: Readonly<Record<string, { readonly origin?: { readonly block: string } }>>
            }
          ).nodes,
        ).flatMap(({ origin }) => {
          if (origin === undefined) return []
          const key = `${origin.block}, saved ${stamp(file)}`
          return checks.flatMap((check) => [`${check}: ${key}`, `${check}: ${key}, ${stored.format}`])
        }),
      ),
    )
    expect([...reasonOf.keys()].filter((each) => !held.has(each))).toEqual([])
    expect([...new Set(reasonOf.values())].filter((reason) => reasons[reason] === undefined)).toEqual([])
  })
}

export function testSavedDecks(shard: number, shards: number) {
  corpus
    .filter((_, index) => index % shards === shard - 1)
    .forEach(({ file, stored, label }) => {
      const opened = doom.readFold(stored.fold)
      describe(label, () => {
        it("opens with today's code, paints, and saves back exactly what storage holds", () => {
          expect(opened, `${label} would not open`).toBeDefined()
          expect(doom.foldToJson(opened!)).toEqual(stored.fold)
          for (const slide of doom.slidesOf(opened!))
            expect(doom.resolveSlide(opened!, slide.id, measure)).not.toEqual([])
        })
        if (opened === undefined) return
        const deck = doom.deckOf(opened)
        const roots = doom
          .slidesOf(opened)
          .flatMap((slide) =>
            doom.childrenOf(opened, slide.id).filter((node) => doom.propOf(node, "origin") !== undefined),
          )
        let switched: doom.Doom
        beforeAll(() => {
          switched = restyled(opened, restyledTo.theme)
        })
        for (const root of roots) {
          const origin = doom.propOf(root, "origin")!
          const name = origin.block
          const key = `${name}, saved ${stamp(file)}`
          const { w, h } = doom.propOf(root, "box")!
          const room = { w, h }
          const placing = (props: object, look: Deck = deck) =>
            drawnOrRefused(() => placedFresh(name, props, look, room))
          const today = once(() => placing(origin.props))
          const changed = once(() => {
            const drawn = today()
            if (typeof drawn === "string") return undefined
            for (const feed of textFeeds({ fold: opened, root }, drawn, origin.props)) {
              const [top, ...rest] = feed.leaf.path
              const words = wordsFor(feed.leaf.words)
              const change = { [top!]: withLeaf(origin.props[top as string], rest, words) }
              const fresh = placing({ ...origin.props, ...change })
              if (typeof fresh === "string") continue
              const after = rebuilt(opened, root, change)
              const control = once(() => {
                const redrawn = rebuilt(drawn.fold, drawn.root, change)
                return { fold: redrawn, root: redrawn.nodes.get(drawn.root.id)!, before: drawn.fold }
              })
              return { feed, words, fresh, after: { fold: after, root: after.nodes.get(root.id)! }, control }
            }
            return undefined
          })

          caseOf("rebuilds from its saved props", key, stored.format, () => {
            const drawn = today()
            return typeof drawn === "string" ? [`today's code refuses the props it was saved with: ${drawn}`] : []
          })

          caseOf("restyles like a fresh placement", key, stored.format, () => {
            const fresh = placing(origin.props, { theme: restyledTo.theme, size: deck.size })
            if (typeof fresh === "string") return []
            const after = { fold: switched, root: switched.nodes.get(root.id)! }
            const found = differences(after, fresh, `a fresh placement in ${restyledTo.id}`)
            if (found.length === 0) return found
            const seen =
              canon(paintOf(after)) === canon(paintOf(fresh)) ? "the painted slide is the same" : "a person sees it"
            const drawn = today()
            const control =
              typeof drawn === "string"
                ? undefined
                : { fold: restyled(drawn.fold, restyledTo.theme), root: drawn.root.id }
            const placedToday =
              control !== undefined &&
              differences({ fold: control.fold, root: control.fold.nodes.get(control.root)! }, fresh, "fresh")
                .length === 0
                ? "a block placed today restyles cleanly"
                : "a block placed today differs too"
            return [...found, `${seen}; ${placedToday}`]
          })

          caseOf("shows new words", key, stored.format, () => {
            const found = changed()
            if (found === undefined) return []
            const { feed, words, after, fresh, control } = found
            const expected = shownWords(fresh.fold, fresh.root)
            const [missing, extra] = apart(expected, shownWords(after.fold, after.root))
            if (missing.length === 0 && extra.length === 0) return []
            const [controlMissing, controlExtra] = apart(expected, shownWords(control().fold, control().root))
            const placedToday =
              controlMissing.length === 0 && controlExtra.length === 0
                ? "a block placed today takes the new words"
                : "a block placed today misses them too"
            return [
              `prop ${feed.leaf.path.join(".")} changed from ${canon(feed.leaf.words)} to ${canon(words)}: expected ${canon(missing)}, the slide shows ${canon(extra)}; ${placedToday}; the saved layer differs from today's drawing in ${feed.drift || "nothing"}`,
            ]
          })

          caseOf("keeps no old fill", key, stored.format, () => {
            const found = changed()
            if (found === undefined) return []
            const { after, fresh, control } = found
            const kept = oldFills(after, fresh, opened)
            if (kept.length === 0) return []
            const inControl = new Set(oldFills(control(), fresh, control().before).map(({ path }) => path))
            return kept.map(
              ({ path, kept, today }) =>
                `${path} keeps fill ${kept}, today draws ${today}; ${inControl.has(path) ? "a block placed today keeps it too" : "a block placed today takes the new fill"}`,
            )
          })
        }
      })
    })
}
