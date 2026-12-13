import type { Param, ShapeDef } from "./shape-def.js"

export type Found = {
  readonly kind: string
  readonly about: string
  readonly category: string
  readonly box: readonly [number, number]
  readonly params: Readonly<Record<string, Param>>
}

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

function score(kind: string, def: ShapeDef, words: readonly string[]): number | undefined {
  const named = wordsOf(kind)
  const said = wordsOf(def.about + " " + def.category)
  let total = 0
  for (const word of words) {
    if (named.includes(word)) total += 0
    else if (named.some((each) => each.startsWith(word))) total += 1
    else if (said.some((each) => each.startsWith(word))) total += 2
    else if (kind.includes(word) || said.some((each) => each.includes(word))) total += 3
    else return undefined
  }
  return total + (kind === words.join("-") ? -10 : 0)
}

export function found(
  registry: Readonly<Record<string, ShapeDef>>,
  query: string,
  category: string | undefined,
  most: number,
): readonly Found[] {
  const words = wordsOf(query)
  return Object.entries(registry)
    .filter(([, def]) => category === undefined || def.category === category)
    .map(([kind, def], order) => ({ kind, def, order, score: score(kind, def, words) }))
    .filter((hit): hit is typeof hit & { score: number } => hit.score !== undefined)
    .sort((left, right) => left.score - right.score || left.order - right.order)
    .slice(0, most)
    .map(({ kind, def }) => ({ kind, about: def.about, category: def.category, box: def.box, params: def.params }))
}
