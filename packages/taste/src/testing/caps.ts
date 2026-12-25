import { limits } from "@airdesign/doom"

import type { Schema } from "../tree/index.js"
import { pathWords, setAt, textLeaves } from "../tree/testing.js"

type Field = Schema[string]

type Value = unknown
type Props = Readonly<Record<string, Value>>

const word = "Quarterly"
const wordsOf = (count: number) => Array.from({ length: count }, () => word).join(" ")
const wordOf = (count: number) => "W".repeat(count)

const labelKey = /^(name|label|title|text|id|key|word|words|term)$/i

const steps = [
  (copy: number) => (copy % 10) * 3,
  (copy: number) => (Math.floor(copy / 10) % 10) * 3,
  (copy: number) => (copy % 3) * 2,
]

function shifted(value: Value, copy: number): Value {
  if (!Array.isArray(value)) return value
  return value.map((each, place) =>
    typeof each === "number" && place < steps.length ? each + steps[place]!(copy) : each,
  )
}

function relabeled(value: Value, copy: number, inside = false): Value {
  if (copy === 0) return value
  if (typeof value === "string") return value === "" ? value : `${value} ${String(copy + 1)}`
  if (Array.isArray(value))
    return inside
      ? shifted(value, copy)
      : value.map((each, place) => (place === 0 ? relabeled(each, copy, true) : each))
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(
      Object.entries(value).map(([key, each]) => [
        key,
        labelKey.test(key) ? relabeled(each, copy, true) : shifted(each, copy),
      ]),
    )
  return value
}

function longest<T>(
  accepts: (value: T) => boolean,
  make: (count: number) => T,
  most: number,
  least = 1,
  slack = 0,
): T | undefined {
  if (!accepts(make(least))) return undefined
  let low = least
  let high = least * 2
  while (high <= most && accepts(make(high))) {
    low = high
    high *= 2
  }
  high = Math.min(high, most + 1)
  while (high - low > Math.max(1, low * slack)) {
    const middle = Math.floor((low + high) / 2)
    if (accepts(make(middle))) low = middle
    else high = middle
  }
  return make(low)
}

const accepted = (property: Field) => (value: Value) => property.accepts(value)

export type Refusal = (field: string, value: Value) => string | undefined

export function mostItems(
  property: Field,
  refusal: Refusal = () => undefined,
  field = "",
  slack = 0,
): Value | undefined {
  const fallback = property.default as Value
  if (!Array.isArray(fallback) || fallback.length === 0) return undefined
  const drawn = (value: Value) => property.accepts(value) && refusal(field, value) === undefined
  const copied = (from: number) => (count: number) =>
    Array.from({ length: count }, (_, at) =>
      at < fallback.length ? fallback[at] : relabeled(fallback[from], at - fallback.length + 1),
    )
  const from = fallback.findIndex((_, at) => drawn(copied(at)(fallback.length + 1)))
  if (from === -1) return undefined
  const items = copied(from)
  const found = longest(accepted(property), items, 4_000, fallback.length) as readonly Value[] | undefined
  if (found === undefined || drawn(found)) return found
  return longest(drawn, items, found.length, fallback.length, slack)
}

const isText = (property: Field) =>
  typeof property.default === "string" && property.options === undefined && property.pictures === undefined

export const longestText = (property: Field): Value | undefined =>
  isText(property) ? longest(accepted(property), wordsOf, limits.valueBytes) : undefined

export const longestWord = (property: Field): Value | undefined =>
  isText(property) ? longest(accepted(property), wordOf, limits.valueBytes) : undefined

export function largestNumber(property: Field): Value | undefined {
  const fallback = property.default as Value
  if (typeof fallback !== "number") return undefined
  const whole = Number.isInteger(fallback)
  if (whole) {
    const found = longest(accepted(property), (count) => count, 1_000_000)
    if (found !== undefined) return found
  }
  return [1e15, 1e12, 1e9, 1e6, 1e4, 1e3, 100, 20, 1].find((each) => property.accepts(each))
}

export type CapsCase = { readonly name: string; readonly props: Props }

const nearMost = 1 / 8

const finders = [
  [
    "at its most items",
    (property: Field, refusal?: Refusal, field?: string) => mostItems(property, refusal, field, nearMost),
  ],
  ["at its longest", longestText],
  ["as one long word", longestWord],
  ["at its largest", largestNumber],
] as const

function nestedTexts(key: string, property: Field): readonly CapsCase[] {
  const seen = new Set<string>()
  return textLeaves(property.default, [key])
    .filter(({ path }) => path.length > 1)
    .filter(({ path }) => {
      const shape = pathWords(path.map((step) => (typeof step === "number" ? 0 : step)))
      if (seen.has(shape)) return false
      seen.add(shape)
      return true
    })
    .flatMap(({ path }) =>
      (
        [
          ["at its longest", wordsOf],
          ["as one long word", wordOf],
        ] as const
      ).flatMap(([words, make]) => {
        const at = (count: number) => setAt(property.default, path.slice(1), make(count))
        const found = longest((value) => property.accepts(value), at, limits.valueBytes)
        return found === undefined ? [] : [{ name: `${pathWords(path)} ${words}`, props: { [key]: found } }]
      }),
    )
}

export function capsOf(schema: Schema, refusal?: Refusal): readonly CapsCase[] {
  const entries = Object.entries(schema) as [string, Field][]
  const alone = entries.flatMap(([key, property]) =>
    finders.flatMap(([words, find]) => {
      const value = find(property, refusal, key)
      return value === undefined ? [] : [{ name: `${key} ${words}`, props: { [key]: value } }]
    }),
  )
  const every = Object.assign({}, ...alone.map(({ props }) => props)) as Props
  const nested = entries.flatMap(([key, property]) => nestedTexts(key, property))
  return [...(alone.length < 2 ? alone : [...alone, { name: "every prop at its cap", props: every }]), ...nested]
}
