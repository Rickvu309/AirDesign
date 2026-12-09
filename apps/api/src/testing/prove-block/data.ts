import { blockProving } from "@airdesign/taste/testing"

import {
  type Box,
  type Deck,
  type Fault,
  type Property,
  type Schema,
  built,
  capsField,
  fairRefusal,
  faultsOf,
  onSlide,
  short,
  stalls,
  verdict,
} from "./shared.js"

const { mostItems } = blockProving.caps

const longLabel = "Northern Europe and the Nordic countries combined"

type Leaf = { readonly path: readonly (string | number)[]; readonly value: unknown }

function leaves(value: unknown, at: readonly (string | number)[] = []): readonly Leaf[] {
  if (Array.isArray(value)) return value.flatMap((each, index) => leaves(each, [...at, index]))
  if (typeof value === "object" && value !== null)
    return Object.entries(value).flatMap(([key, each]) => leaves(each, [...at, key]))
  return [{ path: at, value }]
}

function mapLeaves(
  value: unknown,
  to: (leaf: unknown, path: readonly (string | number)[]) => unknown,
  at: readonly (string | number)[] = [],
): unknown {
  if (Array.isArray(value)) return value.map((each, index) => mapLeaves(each, to, [...at, index]))
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, mapLeaves(each, to, [...at, key])]))
  return to(value, at)
}

const numbers = (value: unknown) => leaves(value).filter(({ value: leaf }) => typeof leaf === "number" && leaf !== 0)
const isFirstItem = (path: readonly (string | number)[]) => path[0] === 0

function casesOf(key: string, property: Property, refusal: (field: string, value: unknown) => string | undefined) {
  const given = property.default as unknown
  const found = numbers(given)
  const cases: [string, unknown][] = []
  if (Array.isArray(given) && given.length > 0) {
    cases.push(["one item", [given[0]]])
    const most = mostItems(property, refusal, key)
    if (Array.isArray(most)) cases.push([`the most items (${String(most.length)})`, most])
    const label = leaves(given[0]).find(({ value }) => typeof value === "string" && value !== "")
    if (label !== undefined)
      cases.push([
        "long labels",
        mapLeaves(given, (leaf, path) =>
          path.length === label.path.length + 1 && path.slice(1).join(".") === label.path.join(".") ? longLabel : leaf,
        ),
      ])
  }
  if (found.length > 0) {
    const first = found[0]!.value as number
    const scale = Array.isArray(given) ? isFirstItem : () => true
    cases.push(
      [
        "one value 1,000 times the rest",
        mapLeaves(given, (leaf, path) => (typeof leaf === "number" && scale(path) && leaf !== 0 ? leaf * 1000 : leaf)),
      ],
      ["every value zero", mapLeaves(given, (leaf) => (typeof leaf === "number" ? 0 : leaf))],
      ["negative values", mapLeaves(given, (leaf) => (typeof leaf === "number" ? -Math.abs(leaf) - 1 : leaf))],
      ["every value equal", mapLeaves(given, (leaf) => (typeof leaf === "number" ? first : leaf))],
    )
  }
  return cases.map(([what, value]) => ({ key, what, props: { [key]: value } }))
}

export function dataBox(name: string, schema: Schema, deck: Deck): Box {
  const refusal = (field: string, value: unknown) => {
    if (stalls.has(name)) return stalls.get(name)
    const drawn = built(name, { [field]: value }, deck)
    if (drawn.kind === "broke") return drawn.note
    return drawn.kind === "refused" && capsField(field, drawn.field) ? drawn.note : undefined
  }

  const cases = Object.entries(schema).flatMap(([key, property]) => casesOf(key, property as Property, refusal))
  if (cases.length === 0) return { box: "Hard data", status: "PASS", evidence: "takes no list or number to vary" }
  const faults: Fault[] = []
  let drawn = 0
  for (const { key, what, props } of cases) {
    const label = `${key} with ${what}`
    const made = built(name, props, deck)
    if (made.kind === "broke") faults.push({ what: `${label}: throws ${short(made.note)}`, input: props })
    else if (made.kind === "refused") {
      if (!fairRefusal(schema, key, made.field, made.note))
        faults.push({ what: `${label}: refused without naming ${key}: ${short(made.note)}`, input: props })
    } else {
      const { fold, slide } = onSlide(made.tree, deck)
      const found = faultsOf(fold, slide)
      if (found.length > 0) faults.push({ what: `${label}: ${found[0]!}`, input: props })
      else drawn += 1
    }
  }
  return verdict(
    "Hard data",
    `${String(cases.length)} data sets`,
    faults,
    `${String(cases.length)} data sets, ${String(drawn)} drawn clean, the rest refused naming their prop`,
  )
}
