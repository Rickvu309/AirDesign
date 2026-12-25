import { barSteps, ringSteps } from "./lay.js"

type Given = Readonly<Record<string, unknown>>
type Row = readonly [string, number | null]

const fields: Readonly<Record<string, readonly string[]>> = {
  bars: ["items"],
  ring: ["items"],
  part: ["count", "total"],
  word: ["word"],
  picture: ["picture"],
}

const blanked = (name: string, at: number) => `${String(at)}${name.slice(1).replace(/\S/gu, "n")}`

export function drawnCubes(given: Given, focusOf: (items: readonly Row[]) => string): Given {
  const shape = String(given.shape)
  const kept = Object.fromEntries(["shape", "turn", ...(fields[shape] ?? [])].map((field) => [field, given[field]]))
  if (!("items" in kept)) return kept
  const items = given.items as readonly Row[]
  const steps = (shape === "ring" ? ringSteps : barSteps)(items.map(([, value]) => value ?? 0))
  const lit = items.findIndex(([name]) => name === focusOf(items))
  return {
    ...kept,
    items: items.map(([name], at) => [blanked(name, at), steps[at]!]),
    focus: lit < 0 ? "" : blanked(items[lit]![0], lit),
  }
}
