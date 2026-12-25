import { readFileSync } from "node:fs"
import path from "node:path"
import * as doom from "@airdesign/doom"
import { variablesOf } from "../index.js"
import { describe, expect, it } from "vitest"

import {
  type Deck,
  type Drawn,
  type Feed,
  canon,
  charsOf,
  leavesOf,
  measure,
  placedFresh,
  plain,
  rebuilt,
  restyled,
  restyledTo,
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

const propKey = (block: string, deck: Saved, at: readonly (string | number)[]) =>
  `${caseKey("data change", block, deck)}, at ${at.join(".")}`

function skipped(key: string, skip: (note: string) => void, why: string) {
  expect(expected[key], `${key} is listed in expected-faults.json but skipped: ${why}`).toBeUndefined()
  skip(why)
}

export function testExpectedFaults() {
  it("lists only cases the corpus holds, each finding under a known kind", () => {
    const held = new Set(
      corpus.flatMap((deck) => {
        const nodes = Object.values(
          (
            deck.stored.fold as {
              readonly nodes: Readonly<Record<string, { readonly origin?: { block: string; props: unknown } }>>
            }
          ).nodes,
        )
        return nodes.flatMap(({ origin }) =>
          origin === undefined
            ? []
            : [
                caseKey("data change", origin.block, deck),
                caseKey("style switch", origin.block, deck),
                ...leavesOf(origin.props).map(({ path: at }) => propKey(origin.block, deck, at)),
              ],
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

function drawnBlocks(deck: Saved, opened: doom.Doom) {
  const look = doom.deckOf(opened)
  return doom.slidesOf(opened).flatMap((slide) => {
    const alone = once(() => slideOnly(deck.stored.fold, slide.id))
    return doom.childrenOf(opened, slide.id).flatMap((root) => {
      const origin = doom.propOf(root, "origin")
      if (origin === undefined) return []
      const { w, h } = doom.propOf(root, "box")!
      const room = { w, h }
      const fed = textFeeds({ fold: opened, root }, origin.props)
      return [
        {
          root,
          origin,
          room,
          look,
          judgedFeeds: oneOfEachKind(fed.feeds, deck.stored.format),
          before: once((): Drawn => ({ fold: alone(), root: alone().nodes.get(root.id)! })),
          today: once(() => placedFresh(origin.block, origin.props, look, room)),
          ...fed,
        },
      ]
    })
  })
}
type Block = ReturnType<typeof drawnBlocks>[number]

const blocksOfDeck = new Map<Saved, readonly Block[]>()

function blocksOf(deck: Saved, opened: doom.Doom): readonly Block[] {
  const found = blocksOfDeck.get(deck) ?? drawnBlocks(deck, opened)
  blocksOfDeck.set(deck, found)
  return found
}

const kindOf = ({ path: at, words, layer: { node } }: Feed) =>
  canon([
    at.map((step) => (typeof step === "number" ? "item" : step)),
    node.type,
    doom.propOf(node, "bound") ?? {},
    doom.propOf(node, "text")?.style,
    plain(charsOf(node)!) === plain(words),
  ])

function oneOfEachKind(feeds: readonly Feed[], format: string): readonly Feed[] {
  const at = format === "wide" ? 0 : -1
  const kinds = new Map<string, Feed[]>()
  for (const feed of feeds) kinds.set(kindOf(feed), [...(kinds.get(kindOf(feed)) ?? []), feed])
  return [...kinds.values()].map((alike) => alike.at(at)!)
}

function testListedCasesRun(decks: readonly Saved[]) {
  it("judges every case expected-faults.json lists for these decks", () => {
    const cases = new Set<string>()
    for (const deck of decks) {
      for (const { origin, feeds, judgedFeeds } of blocksOfDeck.get(deck) ?? []) {
        for (const question of ["data change", "style switch"]) cases.add(caseKey(question, origin.block, deck))
        for (const feed of [...feeds.slice(0, 1), ...judgedFeeds]) cases.add(propKey(origin.block, deck, feed.path))
      }
    }
    const listed = Object.keys(expected).filter((key) => cases.has(key.split(", at ")[0]!))
    expect(listed.filter((key) => !cases.has(key))).toEqual([])
  })
}

function testPropChanges(deck: Saved, block: Block, feeds: readonly Feed[]) {
  const { origin, look, room } = block
  for (const feed of feeds) {
    const key = propKey(origin.block, deck, feed.path)
    it(key, ({ skip }) => {
      const today = block.today()
      if (typeof today === "string") return skipped(key, skip, "a block placed today refuses the saved props")
      const before = block.before()
      const [top, ...inside] = feed.path
      const words = wordsFor(feed.words)
      const asked = { [top!]: withLeaf((origin.props as Readonly<Record<string, unknown>>)[top!], inside, words) }
      const todayAfter = placedFresh(origin.block, { ...origin.props, ...asked }, look, room)
      if (typeof todayAfter === "string") return skipped(key, skip, "a block placed today refuses the new words")
      if (!shows(todayAfter, words)) return skipped(key, skip, "a block placed today does not show the new words")
      const after = rebuilt(before.fold, before.root, asked)
      return judged(
        key,
        typeof after === "string"
          ? [`refused rebuild: ${after}`]
          : changeFindings({
              before,
              after: { fold: after, root: after.nodes.get(before.root.id)! },
              todayBefore: today,
              todayAfter,
              fed: feed.layer.node.id,
              words,
            }),
      )
    })
  }
}

function testLaterProps(decks: readonly Saved[]) {
  for (const deck of decks) {
    const opened = doom.readFold(deck.stored.fold)
    if (opened === undefined) continue
    describe(`${deck.label}, every prop after the first`, () => {
      for (const block of blocksOf(deck, opened))
        testPropChanges(
          deck,
          block,
          block.judgedFeeds.filter((feed) => feed !== block.feeds[0]),
        )
    })
  }
}

export function testSavedDecks(decks: readonly Saved[], props: "first" | "every") {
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
      const styled: Deck = { theme: restyledTo.theme, size: doom.deckOf(opened).size }
      const variables = variablesOf(styled.theme, styled.size)
      const switched = once(() => restyled(opened, restyledTo.theme))
      for (const block of blocksOf(deck, opened)) {
        const { origin, root, room } = block

        const change = caseKey("data change", origin.block, deck)
        it(change, () => {
          const today = block.today()
          judged(change, typeof today === "string" ? [`refused rebuild: ${today}`] : [])
        })
        for (const { path: at, why } of block.skips) {
          const key = propKey(origin.block, deck, at)
          it(key, ({ skip }) => skipped(key, skip, why))
        }
        testPropChanges(deck, block, props === "first" ? block.feeds.slice(0, 1) : block.judgedFeeds)

        const switching = caseKey("style switch", origin.block, deck)
        it(switching, () => {
          const after = switched()
          judged(
            switching,
            switchFindings(
              { fold: opened, root },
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

export function testFullPart(part: number, of: number) {
  const mine = (decks: readonly Saved[]) => decks.filter((_, index) => index % of === part - 1)
  testSavedDecks(mine(rest), "every")
  testLaterProps(mine(sample))
  testListedCasesRun([...mine(rest), ...mine(sample)])
}
