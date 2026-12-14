import { type Aliases, type Near, aliased, counts } from "../../tree/index.js"
import aliases from "./aliases.json" with { type: "json" }
import meanings from "./meanings.json" with { type: "json" }

type Meanings = Readonly<Record<string, string>>
type Words = { readonly aliases?: Aliases; readonly meanings?: Meanings; readonly hints?: Meanings }

const plain = (word: string) => word.toLowerCase().replaceAll(/[^\p{L}\p{N}]/gu, "")
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function nearest(asked: string, names: readonly string[], { aliases = {}, meanings = {} }: Words = {}) {
  const said = plain(asked)
  const { shortest } = counts({ shortest: 3 })
  const keys = [
    ...names.map((name) => [plain(name), name] as const),
    ...Object.entries(aliases).map(([word, name]) => [plain(word), name] as const),
    ...Object.entries(meanings).map(([word, name]) => [plain(word), name] as const),
  ].filter(([key, name]) => key.length >= shortest && names.includes(name))
  const whole = keys.find(([key]) => key === said)
  if (whole !== undefined) return whole[1]
  const inside = keys
    .filter(([key]) => said.includes(key))
    .sort(([a], [b]) => b.length - a.length || said.lastIndexOf(b) - said.lastIndexOf(a))
  return inside[0]?.[1]
}

function swapNote(field: string, asked: string, found: string | undefined, names: readonly string[], hints: Meanings) {
  const did = found === undefined ? "is left out, so the default draws" : `is drawn as ${JSON.stringify(found)}`
  const told = Object.entries(hints).flatMap(([word, hint]) => (plain(asked).includes(plain(word)) ? [` ${hint}`] : []))
  return `${field} ${JSON.stringify(asked)} ${did}. ${field} takes ${names.join(", ")}.${told.join("")}`
}

function nearChoice(names: readonly string[], fallback: string, words: Words = {}) {
  return (value: unknown, field: string): Near | undefined => {
    if (typeof value !== "string" || names.includes(value) || Object.hasOwn(words.aliases ?? {}, value))
      return undefined
    const found = nearest(value, names, words) ?? fallback
    return { value: found, notes: [swapNote(field, value, found, names, words.hints ?? {})] }
  }
}

function nearKeys(names: Readonly<Record<string, readonly string[]>>, near: Readonly<Record<string, Words>>) {
  return (value: unknown, field: string): Near | undefined => {
    if (!isRecord(value)) return undefined
    const notes: string[] = []
    const settled: [string, unknown][] = []
    for (const [key, each] of Object.entries(value)) {
      const words = near[key] ?? {}
      const known = names[key]
      if (
        known === undefined ||
        typeof each !== "string" ||
        known.includes(String(aliased(each, words.aliases ?? {})))
      ) {
        settled.push([key, each])
        continue
      }
      const found = nearest(each, known, words)
      notes.push(swapNote(`${field}.${key}`, each, found, known, words.hints ?? {}))
      if (found !== undefined) settled.push([key, found])
    }
    return notes.length === 0 ? undefined : { value: Object.fromEntries(settled), notes }
  }
}

const look = {
  outfit: { aliases: aliases.outfit, meanings: meanings.outfit },
  hair: { aliases: aliases.hair, meanings: meanings.hair },
}
const held = { aliases: aliases.held, meanings: meanings.held, hints: meanings.hints }

export const characterNear = {
  look: (names: Readonly<Record<string, readonly string[]>>) => nearKeys(names, look),
  held: (names: Readonly<Record<string, readonly string[]>>) =>
    nearKeys(names, Object.fromEntries(Object.keys(names).map((side) => [side, held]))),
  thing: (names: readonly string[]) => nearChoice(names, "auto", { meanings: meanings.thing }),
}
