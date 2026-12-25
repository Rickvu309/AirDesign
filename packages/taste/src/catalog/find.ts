import shippedNames from "../../files/blocks/names.json" with { type: "json" }
import { families } from "../families/kit/index.js"
import { needs } from "../variables/index.js"
import { jobsOf, type SlideJob, slideJobDescriptions } from "../families/kit/index.js"
import { guides } from "../guides.js"
import { pieces } from "../pieces.js"
import type { Product } from "@airdesign/doom"
import { offeredStyles, styleText } from "../variables/index.js"
import { drawGuide, drawnNames } from "./block-renames.js"
import { offeredBlocks } from "./offered-blocks.js"
import { quote } from "../tree/index.js"
import findExamples from "./find-examples.json" with { type: "json" }
import findPurposes from "./find-purposes.json" with { type: "json" }
import findWords from "./find-words.json" with { type: "json" }

export const findKinds = ["block", "piece", "style", "guide"] as const
export type FindKind = (typeof findKinds)[number]

type Words = readonly (readonly [text: string, weight: number])[]

export type Unit = {
  readonly kind: FindKind
  readonly name: string
  readonly for: string
  readonly size?: string
  readonly use: string
  readonly guide?: string
}

type Source = {
  readonly unit: Unit
  readonly names: readonly string[]
  readonly words: Words
  readonly purposes?: ReadonlySet<string>
}

const weight = {
  name: 6,
  purposeKind: 3,
  purpose: 4,
  example: 5,
  evidence: 3,
  part: 3,
  guidance: 1.5,
  job: 1.5,
  prop: 1,
  need: 0.5,
  body: 0.5,
}

export const queryLength = 500

const skipped = new Set(
  "a an and are as at be by do does each for from how in into is it its of on one or our show that the their them they this to we what when where which who with your".split(
    " ",
  ),
)

const synonyms: Readonly<Record<string, readonly string[]>> = findWords.synonyms

function plural(word: string): string {
  if (word.length <= 3) return word
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`
  if (word.endsWith("sses")) return word.slice(0, -2)
  if (word.endsWith("ss") || word.endsWith("us") || word.endsWith("is")) return word
  if (word.endsWith("s")) return word.slice(0, -1)
  return word
}

const american: readonly (readonly [RegExp, string])[] = [
  [/iz(e|ed|es|ing|ation|ations)$/, "is$1"],
  [/yz(e|ed|es|ing)$/, "ys$1"],
  [/or$/, "our"],
]

function stem(word: string): string {
  const one = plural(word)
  const british = one.length <= 4 ? one : american.reduce((each, [from, to]) => each.replace(from, to), one)
  return british
}

const tokensOf = (text: string): readonly string[] =>
  text
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== "")

export const wordsOf = (text: string): readonly string[] =>
  tokensOf(text)
    .filter((word) => !skipped.has(word))
    .map(stem)

const plainDrawings: ReadonlySet<string> = new Set(findWords.plainDrawings.flatMap(wordsOf))

type Purpose = {
  readonly says: readonly string[]
  readonly needs?: readonly string[]
  readonly jobs?: readonly string[]
  readonly evidence?: readonly string[]
}

export const purposes: Readonly<Record<string, Purpose>> = findPurposes.purposes

const saidPurposes = new Map<string, string[]>()
for (const [purpose, { says }] of Object.entries(purposes))
  for (const word of says)
    for (const each of new Set([word, stem(word)])) saidPurposes.set(each, [...(saidPurposes.get(each) ?? []), purpose])

const liftedKinds = new Map<string, FindKind[]>()
for (const [kind, says] of Object.entries(findPurposes.lifts) as [FindKind, string[]][])
  for (const word of says) liftedKinds.set(stem(word), [...(liftedKinds.get(stem(word)) ?? []), kind])

function purposesOf(need: string, jobs: readonly SlideJob[], evidence: readonly string[]): ReadonlySet<string> {
  return new Set(
    Object.entries(purposes).flatMap(([purpose, held]) =>
      (held.needs ?? []).includes(need) ||
      jobs.some((job) => (held.jobs ?? []).includes(job)) ||
      evidence.some((line) => (held.evidence ?? []).includes(line))
        ? [purpose]
        : [],
    ),
  )
}

const oldNames = (name: string) =>
  Object.entries(shippedNames as Readonly<Record<string, string | null>>).flatMap(([old, now]) =>
    now === name && old !== name ? [old] : [],
  )

const examples: Readonly<Record<string, readonly string[]>> = findExamples

export const examplesOf = (name: string): readonly string[] => (Object.hasOwn(examples, name) ? examples[name]! : [])

function blockUnits(): readonly Source[] {
  return offeredBlocks().map((definition) => {
    const jobs = jobsOf(definition.evidence)
    return {
      unit: {
        kind: "block",
        name: definition.name,
        for: definition.purpose,
        use: `insert({ kind: "block", block: ${quote(definition.name)}, ${["parent", ...Object.keys(definition.props)].join(", ")} })`,
        guide: `kit/${definition.name}`,
      },
      names: [definition.name, ...oldNames(definition.name)],
      words: [
        [definition.purpose, weight.purpose],
        ...examplesOf(definition.name).map((ask) => [ask, weight.example] as const),
        ...definition.evidence.map((line) => [line, weight.evidence] as const),
        [definition.guidance ?? "", weight.guidance],
        ...jobs.map((job) => [`${job} ${slideJobDescriptions[job]}`, weight.job] as const),
        [[...Object.keys(definition.props), ...definition.variants].join(" "), weight.prop],
        [`${definition.need} ${needs[definition.need]}`, weight.need],
        [definition.family === undefined ? "" : families[definition.family].title, weight.job],
      ],
      purposes: purposesOf(definition.need, jobs, definition.evidence),
    }
  })
}

const kitGuide = (product: Product) => guides(product).find((guide) => guide.name === "kit")?.markdown ?? ""

function pieceUnits(product: Product): readonly Source[] {
  const lines = kitGuide(product).split("\n")
  return pieces().map(({ name }) => {
    const said = lines.find((line) => line.startsWith(`- \`kit/${name}\` (`)) ?? ""
    const line = said.replace(/^- `[^`]+` \([^)]*\)\. /, "")
    const size = /^- `[^`]+` \(([^)]*)\)/.exec(said)?.[1]
    return {
      unit: {
        kind: "piece" as const,
        name: `kit/${name}`,
        for: line
          .split(". ")
          .filter((sentence, at) => at === 0 || sentence.startsWith("Place "))
          .join(". ")
          .replace(/\.?$/, "."),
        ...(size === undefined ? {} : { size }),
        use: `copy({ from: "kit/${name}", parent })`,
        guide: "kit",
      },
      names: [name],
      words: [[line.replace(/`[^`]*`/g, (span) => (/[.(]/.test(span) ? "" : span)), weight.purpose]] as Words,
    }
  })
}

function styleUnits(): readonly Source[] {
  return offeredStyles.map(({ id }) => {
    const text = styleText(id)!
    return {
      unit: { kind: "style" as const, name: id, for: text.summary, use: `variables({ style: ${quote(id)} })` },
      names: [id],
      words: [
        [`style theme ${text.summary}`, weight.purpose],
        [text.markdown, weight.body],
      ] as Words,
    }
  })
}

const prefixes = { deck: "", page: "page/", motion: "" } as const satisfies Readonly<Record<Product, string>>

export const guideCall = (name: string, product: Product) =>
  `airdesign_read_skill({ name: ${quote(`${prefixes[product]}${name}`)} })`

const drawingGuides = new Set([drawGuide, "illustrate"])

const ordinaryIcons = " icon set"

function guideUnits(product: Product): readonly Source[] {
  return guides(product)
    .filter((guide) => guide.name !== "kit" && guide.name !== "execute")
    .map((guide) => ({
      unit: {
        kind: "guide" as const,
        name: guide.name,
        for: guide.description,
        use: guideCall(guide.name, product),
      },
      names: guide.name === drawGuide ? [guide.name, ...drawnNames] : [guide.name],
      words: [
        [
          guide.name === "illustrate" ? guide.description.replace(ordinaryIcons, "") : guide.description,
          weight.evidence,
        ],
        ...(drawingGuides.has(guide.name) ? examplesOf(guide.name) : []).map((ask) => [ask, weight.example] as const),
        [guide.markdown, weight.body],
      ] as Words,
    }))
}

type Indexed = {
  readonly unit: Unit
  readonly weights: ReadonlyMap<string, number>
  readonly names: readonly (readonly string[])[]
  readonly purposes: ReadonlySet<string>
}

function indexed({ unit, names, words, purposes = new Set() }: Source): Indexed {
  const weights = new Map<string, number>()
  for (const [text, each] of [...names.map((name) => [name, weight.part] as const), ...words])
    for (const word of wordsOf(text)) weights.set(word, Math.max(weights.get(word) ?? 0, each))
  return { unit, weights, names: names.map(wordsOf), purposes }
}

type Index = {
  readonly units: readonly Indexed[]
  readonly rarity: ReadonlyMap<string, number>
  readonly purposeRarity: ReadonlyMap<string, number>
}

const built = new Map<Product, Index>()

const rarityOf = (counts: ReadonlyMap<string, number>, total: number) =>
  new Map([...counts].map(([word, count]) => [word, Math.log(1 + total / count)]))

export function findIndex(product: Product): Index {
  const kept = built.get(product)
  if (kept !== undefined) return kept
  const units = [...blockUnits(), ...pieceUnits(product), ...styleUnits(), ...guideUnits(product)].map(indexed)
  const holding = new Map<string, number>()
  const serving = new Map<string, number>()
  for (const { weights, purposes } of units) {
    for (const word of weights.keys()) holding.set(word, (holding.get(word) ?? 0) + 1)
    for (const purpose of purposes) serving.set(purpose, (serving.get(purpose) ?? 0) + 1)
  }
  const index = { units, rarity: rarityOf(holding, units.length), purposeRarity: rarityOf(serving, units.length) }
  built.set(product, index)
  return index
}

type Asked = {
  readonly terms: readonly (readonly string[])[]
  readonly purposes: ReadonlyMap<string, readonly number[]>
  readonly lifted: ReadonlySet<FindKind>
}

const settings = new Set(["at", "beside", "in", "on", "under", "with"])

function drawsPlainly(said: readonly string[]): boolean {
  const at = said.indexOf("draw")
  if (at < 0) return false
  const object = said.slice(at + 1)
  const setting = object.findIndex((word) => settings.has(word))
  return object.slice(0, setting < 0 ? object.length : setting).some((word) => plainDrawings.has(stem(word)))
}

function asked(query: string): Asked {
  const said = [...new Set(tokensOf(query.slice(0, queryLength)))]
  const plainly = drawsPlainly(said)
  const words = said.filter((word) => !skipped.has(word) && !(plainly && word === "draw")).map(stem)
  const terms = [...new Set(words)].map((word) => [
    word,
    ...(Object.hasOwn(synonyms, word) ? synonyms[word]! : []).flatMap(wordsOf),
  ])
  const purposes = new Map<string, number[]>()
  const lifted = new Set<FindKind>()
  for (const token of said) {
    const word = stem(token)
    for (const purpose of saidPurposes.get(token) ?? saidPurposes.get(word) ?? []) {
      const at = terms.findIndex((term) => term[0] === word)
      purposes.set(purpose, [...(purposes.get(purpose) ?? []), ...(at < 0 ? [] : [at])])
    }
    for (const kind of liftedKinds.get(word) ?? []) lifted.add(kind)
  }
  return { terms, purposes, lifted }
}

type Scored = { readonly unit: Unit; readonly score: number; readonly coverage: number }

const covered = 0.5

export const weakOf = (hits: readonly Scored[]): boolean => (hits[0]?.coverage ?? 0) < covered

export function shownOf(hits: readonly Scored[], count: number): readonly Scored[] {
  const lead = hits.slice(0, count - 1)
  const kinds = new Set(lead.map(({ unit }) => unit.kind))
  const [other] = hits
    .slice(count - 1)
    .filter(({ unit, coverage }) => !kinds.has(unit.kind) && coverage >= covered)
    .toSorted((a, b) => b.score - a.score)
  return [...lead, ...(other === undefined ? hits.slice(count - 1, count) : [other])]
}

export function findScored(query: string, product: Product, kind?: FindKind): readonly Scored[] {
  const { units, rarity, purposeRarity } = findIndex(product)
  const { terms, purposes, lifted } = asked(query)
  const purposeful = new Set([...purposes.values()].flat())
  const rarest = Math.log(1 + units.length)
  const worth = terms.map((term, at) =>
    Math.max(purposeful.has(at) ? 1 : 0, ...term.map((word) => (rarity.get(word) ?? rarest) / rarest)),
  )
  const reach = worth.reduce((sum, each) => sum + each, 0)
  const said = new Set(terms.flat())
  return units
    .filter(({ unit }) => kind === undefined || unit.kind === kind)
    .map(({ unit, weights, names, purposes: serves }) => {
      const named = new Set(names.filter((name) => name.length > 0 && name.every((word) => said.has(word))).flat())
      const covered = new Set<number>()
      let score = 0
      terms.forEach((term, at) => {
        const best = Math.max(
          0,
          ...term.map((word) => (named.has(word) ? weight.name : (weights.get(word) ?? 0)) * (rarity.get(word) ?? 0)),
        )
        if (best > 0) covered.add(at)
        score += best
      })
      for (const [purpose, from] of purposes) {
        if (!serves.has(purpose)) continue
        score += weight.purposeKind * (purposeRarity.get(purpose) ?? 0)
        for (const at of from) covered.add(at)
      }
      const coverage = reach === 0 ? 1 : [...covered].reduce((sum, at) => sum + worth[at]!, 0) / reach
      const called = terms.length > 0 && terms.every(([word]) => named.has(word!))
      return { unit, score, coverage, called, tier: tierOf(unit, kind, lifted) }
    })
    .filter(({ score }) => score > 0)
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        Number(b.called) - Number(a.called) ||
        b.score - a.score ||
        (a.unit.name < b.unit.name ? -1 : 1),
    )
    .map(({ unit, score, coverage }) => ({ unit, score, coverage }))
}

const tierOf = (unit: Unit, kind: FindKind | undefined, lifted: ReadonlySet<FindKind>) =>
  kind !== undefined ||
  unit.kind === "block" ||
  unit.kind === "piece" ||
  drawingGuides.has(unit.name) ||
  lifted.has(unit.kind)
    ? 0
    : 1
