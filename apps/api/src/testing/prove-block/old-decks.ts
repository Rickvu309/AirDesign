import * as doom from "@airdesign/doom"

import { blockProving } from "@airdesign/taste/testing"
import { type Box, type Fault, short, verdict } from "./shared.js"

const { layersOf, placedFresh, rebuilt, savedDecks, slideOnly } = blockProving.corpus
type Drawn = { readonly fold: doom.Doom; readonly root: doom.Node }

type Path = readonly (string | number)[]
type Held = { readonly where: string; readonly fold: doom.Doom; readonly root: doom.Node }

const leavesPerBlock = 8

function numbersIn(value: unknown, at: Path = []): readonly { readonly path: Path; readonly value: number }[] {
  if (typeof value === "number") return Number.isFinite(value) && value !== 0 ? [{ path: at, value }] : []
  if (Array.isArray(value)) return value.flatMap((each, index) => numbersIn(each, [...at, index]))
  if (typeof value === "object" && value !== null)
    return Object.entries(value).flatMap(([key, each]) => numbersIn(each, [...at, key]))
  return []
}

function withNumber(value: unknown, [head, ...rest]: Path, next: number): unknown {
  if (head === undefined) return next
  if (Array.isArray(value)) return value.map((each, index) => (index === head ? withNumber(each, rest, next) : each))
  const record = value as Readonly<Record<string, unknown>>
  return { ...record, [head]: withNumber(record[head], rest, next) }
}

const spread = <T>(all: readonly T[], most: number): readonly T[] =>
  all.length <= most
    ? all
    : [...new Set(Array.from({ length: most }, (_, at) => Math.round((at * (all.length - 1)) / (most - 1))))].map(
        (at) => all[at]!,
      )

const nudged = (value: number) => (Number.isInteger(value) ? value + 3 : Math.round((value * 1.1 + 0.01) * 1000) / 1000)

const blocksNamed = (fold: unknown) =>
  new Set(Array.from(JSON.stringify(fold).matchAll(/"block":"([^"]*)"/gu), ([, name]) => name))
const readCorpus = () =>
  savedDecks().map(({ file, saved }) => ({
    file,
    decks: saved.decks.map((stored) => ({ stored, named: blocksNamed(stored.fold) })),
  }))
let corpus: ReturnType<typeof readCorpus> | undefined

export function heldIn(name: string): readonly Held[] {
  corpus ??= readCorpus()
  return corpus.flatMap(({ file, decks }) =>
    decks.flatMap(({ stored, named }, index) => {
      if (!named.has(name)) return []
      const opened = doom.readFold(stored.fold)
      if (opened === undefined) return []
      return doom.slidesOf(opened).flatMap((slide) =>
        doom.childrenOf(opened, slide.id).flatMap((root) => {
          if (doom.propOf(root, "origin")?.block !== name) return []
          const fold = slideOnly(stored.fold, slide.id)
          const where = `${file.replace(/\.json\.gz$/u, "")} ${stored.format} deck ${String(index + 1)}`
          return [{ where, fold, root: fold.nodes.get(root.id)! }]
        }),
      )
    }),
  )
}

const textsOf = (drawn: Drawn) =>
  new Map(
    layersOf(drawn).flatMap(({ path, node }) => {
      const chars = doom.propOf(node, "text")?.chars
      return chars === undefined ? [] : [[path, chars] as const]
    }),
  )

const byHand = (drawn: Drawn, path: string) => {
  const layer = layersOf(drawn).find((each) => each.path === path)
  return doom.propOf(layer?.node, "hand")?.["text.chars"] === true
}

export function oldDecksBox(name: string): Box {
  const held = heldIn(name)
  if (held.length === 0) return { box: "Old decks", status: "PASS", evidence: "no saved-corpus deck holds this block" }
  const faults: Fault[] = []
  let changes = 0
  let tried = 0
  for (const { where, fold, root } of held) {
    const origin = doom.propOf(root, "origin")!
    const { theme, size } = doom.deckOf(fold)
    const { w, h } = doom.propOf(root, "box")!
    const freshBefore = placedFresh(name, origin.props, { theme, size }, { w, h })
    if (typeof freshBefore === "string") continue
    const all = numbersIn(origin.props)
    for (const { path, value } of spread(all, leavesPerBlock)) {
      tried += 1
      const next = nudged(value)
      const alone = withNumber(origin.props, path, next) as Readonly<Record<string, unknown>>
      const partner = all.find((each) => each.path !== path && String(each.path[0]) === String(path[0]))
      const kept =
        partner === undefined
          ? alone
          : (withNumber(alone, partner.path, partner.value - (next - value)) as Readonly<Record<string, unknown>>)
      const tries = [alone, kept]
      const drawn = tries
        .map((props) => ({ props, fresh: placedFresh(name, props, { theme, size }, { w, h }) }))
        .find(({ fresh }) => typeof fresh !== "string")
      if (drawn === undefined) continue
      const { props, fresh: freshAfter } = drawn as { props: Readonly<Record<string, unknown>>; fresh: Drawn }
      const top = String(path[0])
      const after = rebuilt(fold, root, { [top]: props[top] })
      const label = `${where}, ${path.join(".")} ${String(value)} to ${String(next)}`
      changes += 1
      if (typeof after === "string") {
        faults.push({ what: `${label}: the rebuild is refused: ${short(after)}`, input: { [top]: props[top] } })
        continue
      }
      const shown = { fold: after, root: after.nodes.get(root.id)! }
      const was = textsOf(freshBefore)
      const now = textsOf(shown)
      for (const [at, words] of textsOf(freshAfter)) {
        const reads = now.get(at)
        if (was.get(at) === words || reads === words || byHand(shown, at) || !/\d/u.test(reads ?? "")) continue
        faults.push({
          what: `${label}: "${at}" reads ${JSON.stringify(reads)}, a fresh drawing reads ${JSON.stringify(words)}`,
          input: { [top]: props[top] },
        })
        break
      }
    }
  }
  if (tried > 0 && changes === 0)
    return {
      box: "Old decks",
      status: "NOT RUN",
      evidence: `could not run: ${String(held.length)} saved blocks hold numbers, and none of ${String(tried)} data changes draws fresh`,
    }
  return verdict(
    "Old decks",
    `${String(changes)} data changes`,
    faults,
    `${String(held.length)} saved blocks, ${String(changes)} data changes: every label that follows the data reads as a fresh drawing`,
  )
}
