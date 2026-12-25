import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import {
  block,
  blockOf,
  BlockPropertyError,
  blocks,
  fitMeasure,
  formats,
  problemRules,
  styles,
  variablesOf,
} from "./index.js"
import { blockDefinitions } from "./catalog/index.js"
import { kitFor } from "./parts/index.js"
import { looksNamed } from "./testing/layout-looks.js"

type Value = unknown
type Deck = { readonly theme: doom.Theme; readonly size: doom.ProductSize }

const fit = fitMeasure
const hasLetter = (said: string) => /\p{L}/u.test(said)

function strings(value: Value, change: (said: string) => string): Value {
  if (typeof value === "string") return change(value)
  if (Array.isArray(value)) return value.map((each) => strings(each, change))
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, strings(each, change)]))
  return value
}

const longer = (said: string) => (said.includes(" ") ? [said, said, said].join(" ") : said)
const again = (said: string) => (hasLetter(said) ? `${said} again` : said)

function doubled(value: Value): readonly Value[] {
  if (!Array.isArray(value) || value.length === 0) return []
  const counts = Array.from({ length: value.length }, (_, at) => value.length - at)
  return counts.flatMap((more) => {
    const extra = Array.from({ length: more }, (_, at) => value[at % value.length])
    return [
      [...value, ...extra.map((each) => strings(each, again))],
      [...value, ...extra],
    ]
  })
}

function lengthened(value: Value): readonly Value[] {
  const long = strings(value, longer)
  return doom.sameValue(long, value) ? [] : [long]
}

const stresses = {
  "twice the items": doubled,
  "three times the text": lengthened,
  "twice the items and three times the text": (value: Value) => [
    ...doubled(value).map((each) => strings(each, longer)),
    ...lengthened(value),
  ],
} as const

const anyDeck: Deck = { theme: styles[0]!.theme, size: formats[0]!.size }
const anyVariables = variablesOf(anyDeck.theme, anyDeck.size)
const listedByName = new Map(blocks().map((each) => [each.name, each]))

function schemaRefuses(name: string, key: string, raw: Value): boolean {
  const definition = blockDefinitions.get(name)!
  const { type } = listedByName.get(name)!.props[key]!
  try {
    definition.build({ [key]: raw }, kitFor(definition, { theme: anyDeck.theme, variables: anyVariables }))
    return false
  } catch (error) {
    return error instanceof BlockPropertyError && error.message === `${name}: ${key} must be ${type}`
  }
}

function stressed(name: string, stress: keyof typeof stresses): Readonly<Record<string, Value>> {
  const { props } = listedByName.get(name)!
  return Object.fromEntries(
    Object.entries(props).flatMap(([key, { default: value }]) => {
      const valid = stresses[stress](value).find((each) => !schemaRefuses(name, key, each))
      return valid === undefined ? [] : [[key, valid]]
    }),
  )
}

type Outcome = { readonly refused: string } | { readonly problems: readonly string[]; readonly pastTheBody: number }

function placed(name: string, props: Value, deck: Deck): Outcome {
  const { minimum: room, ...listed } = blockOf(name, variablesOf(deck.theme, deck.size), deck.theme)!
  let tree: doom.TreeNode
  try {
    tree = block(name, props, { ...deck, room })
  } catch (error) {
    if (error instanceof BlockPropertyError) return { refused: error.message }
    throw error
  }
  const v = variablesOf(deck.theme, deck.size)
  const whole = listed.fills === "slide"
  const at = whole ? { x: 0, y: 0 } : { x: Number(v["layout.margin.side"]), y: Number(v["layout.region.body.y"]) }
  const held = Number(v[whole ? "layout.slide.h" : "layout.region.body.h"])
  const own = tree.props as doom.Props
  const { doom: fold, slides } = doom.doomFromTree({
    ...deck,
    slides: [{ name: "Stress", children: [{ ...tree, props: { ...own, box: { ...own.box, ...at, ...room } } }] }],
  })
  const [drawn] = doom.resolveSlide(fold, slides[0]!, fit)
  const problems = doom.layoutProblems(fold, slides, fit, problemRules).map(({ code, node }) => {
    const named = doom.propOf(fold.nodes.get(node), "name") ?? node
    return `${code} at ${named}`
  })
  return { problems, pastTheBody: Math.max(0, Math.ceil(drawn!.box.h - held)) }
}

const cases = blocks().flatMap(({ name }) =>
  Object.keys(stresses).map((stress) => ({
    name,
    stress,
    props: stressed(name, stress as keyof typeof stresses),
  })),
)

describe("a block given an agent's long content in its smallest box", () => {
  for (const { name: format, size } of formats)
    for (const { label: style, theme } of looksNamed("house", "consulting/dense"))
      describe(`${style} / ${format}`, () => {
        it.each(cases)(
          "draws $name with $stress inside its room with no problems, or refuses it",
          ({ name, props }) => {
            const outcome = placed(name, props, { theme, size })
            if (!("refused" in outcome)) expect(outcome).toEqual({ problems: [], pastTheBody: 0 })
          },
        )
      })
})
