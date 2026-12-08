import shippedNames from "../../files/blocks/names.json" with { type: "json" }
import { families } from "../families/kit/families.js"
import { needs } from "../families/kit/needs.js"
import { jobsOf, slideJobDescriptions } from "../families/kit/slide-jobs.js"
import { guides } from "../guides.js"
import { pieces } from "../pieces.js"
import { styles, styleText } from "../styles.js"
import { blockDefinitions } from "./block-names.js"
import findWords from "./find-words.json" with { type: "json" }

export const findKinds = ["block", "piece", "style", "guide"] as const
export type FindKind = (typeof findKinds)[number]

type Words = readonly (readonly [text: string, weight: number])[]

export type Unit = {
  readonly kind: FindKind
  readonly name: string
  readonly for: string
  readonly use: string
  readonly props?: Readonly<Record<string, string>>
  readonly guide?: string
}

type Indexed = { readonly unit: Unit; readonly weights: ReadonlyMap<string, number> }

const weight = { name: 6, purpose: 4, evidence: 3, guidance: 1.5, job: 1.5, prop: 1, need: 0.5, body: 0.5 }

const skipped = new Set(
  "a an and are as at be by do does each for from how in into is it its of on one or our show that the their them they this to we what when where which who with your".split(
    " ",
  ),
)

const synonyms: Readonly<Record<string, readonly string[]>> = findWords.synonyms

function stem(word: string): string {
  if (word.length <= 3) return word
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`
  if (word.endsWith("sses")) return word.slice(0, -2)
  if (word.endsWith("ss") || word.endsWith("us") || word.endsWith("is")) return word
  if (word.endsWith("s")) return word.slice(0, -1)
  return word
}

export const wordsOf = (text: string): readonly string[] =>
  text
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== "" && !skipped.has(word))
    .map(stem)

const oldNames = (name: string) =>
  Object.entries(shippedNames as Readonly<Record<string, string | null>>).flatMap(([old, now]) =>
    now === name && old !== name ? [old] : [],
  )

function blockUnits(): readonly { readonly unit: Unit; readonly words: Words }[] {
  return [...blockDefinitions.values()].map((definition) => {
    const props = Object.fromEntries(Object.entries(definition.props).map(([key, { type }]) => [key, type] as const))
    const jobs = jobsOf(definition.evidence)
    return {
      unit: {
        kind: "block",
        name: definition.name,
        for: definition.purpose,
        use: `insert({ kind: "block", block: "${definition.name}", ${["parent", ...Object.keys(props)].join(", ")} })`,
        props,
        guide: `kit/${definition.name}`,
      },
      words: [
        [definition.name, weight.name],
        ...oldNames(definition.name).map((old) => [old, weight.name] as const),
        [definition.purpose, weight.purpose],
        ...definition.evidence.map((line) => [line, weight.evidence] as const),
        [definition.guidance ?? "", weight.guidance],
        ...jobs.map((job) => [`${job} ${slideJobDescriptions[job]}`, weight.job] as const),
        [[...Object.keys(definition.props), ...definition.variants].join(" "), weight.prop],
        [`${definition.need} ${needs[definition.need]}`, weight.need],
        [definition.family === undefined ? "" : families[definition.family].title, weight.job],
      ],
    }
  })
}

const kitGuide = () => guides().find((guide) => guide.name === "kit")?.markdown ?? ""

function pieceUnits() {
  const lines = kitGuide().split("\n")
  return pieces().map(({ name }) => {
    const said = lines.find((line) => line.startsWith(`- \`kit/${name}\` (`)) ?? ""
    const line = said.replace(/^- `[^`]+` \([^)]*\)\. /, "")
    return {
      unit: {
        kind: "piece" as const,
        name: `kit/${name}`,
        for: line.split(". ")[0]!.replace(/\.?$/, "."),
        use: `copy({ from: "kit/${name}", parent })`,
        guide: "kit",
      },
      words: [
        [name, weight.name],
        [line, weight.purpose],
      ] as Words,
    }
  })
}

function styleUnits() {
  return styles.map(({ id }) => {
    const text = styleText(id)!
    return {
      unit: { kind: "style" as const, name: id, for: text.summary, use: `variables({ style: "${id}" })` },
      words: [
        [id, weight.name],
        [`style theme ${text.summary}`, weight.purpose],
        [text.markdown, weight.body],
      ] as Words,
    }
  })
}

function guideUnits() {
  return guides()
    .filter((guide) => guide.name !== "kit" && guide.name !== "execute")
    .map((guide) => ({
      unit: {
        kind: "guide" as const,
        name: guide.name,
        for: guide.description,
        use: `airdesign_read_skill({ name: "${guide.name}" })`,
      },
      words: [
        [guide.name, weight.name],
        [guide.description, weight.evidence],
        [guide.markdown, weight.body],
      ] as Words,
    }))
}

function indexed({ unit, words }: { readonly unit: Unit; readonly words: Words }): Indexed {
  const weights = new Map<string, number>()
  for (const [text, each] of words)
    for (const word of wordsOf(text)) weights.set(word, Math.max(weights.get(word) ?? 0, each))
  return { unit, weights }
}

type Index = { readonly units: readonly Indexed[]; readonly rarity: ReadonlyMap<string, number> }

let built: Index | undefined

export function findIndex(): Index {
  if (built !== undefined) return built
  const units = [...blockUnits(), ...pieceUnits(), ...styleUnits(), ...guideUnits()].map(indexed)
  const holding = new Map<string, number>()
  for (const { weights } of units) for (const word of weights.keys()) holding.set(word, (holding.get(word) ?? 0) + 1)
  const rarity = new Map([...holding].map(([word, count]) => [word, Math.log(1 + units.length / count)]))
  return (built = { units, rarity })
}

function asked(query: string): readonly (readonly string[])[] {
  return wordsOf(query).map((word) => [
    word,
    ...(Object.hasOwn(synonyms, word) ? synonyms[word]! : []).flatMap(wordsOf),
  ])
}

export function findUnits(query: string, kind?: FindKind): readonly Unit[] {
  const { units, rarity } = findIndex()
  const terms = asked(query)
  return units
    .filter(({ unit }) => kind === undefined || unit.kind === kind)
    .map(({ unit, weights }) => ({
      unit,
      score: terms.reduce(
        (sum, term) => sum + Math.max(0, ...term.map((word) => (weights.get(word) ?? 0) * (rarity.get(word) ?? 0))),
        0,
      ),
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || (a.unit.name < b.unit.name ? -1 : 1))
    .map(({ unit }) => unit)
}
