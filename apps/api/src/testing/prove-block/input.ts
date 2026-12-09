import type * as doom from "@airdesign/doom"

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
  short,
  stalls,
  verdict,
} from "./shared.js"

const { largestNumber, longestText, longestWord, mostItems } = blockProving.caps

type Case = { readonly key: string; readonly what: string; readonly props: object }

const unread = "zzUnread"
const markup = "<b>Q3</b><script>alert(1)</script>"
const control = "Q3\u0007\u202e"

const wrongType = (value: unknown): unknown =>
  typeof value === "string" ? 42 : typeof value === "number" ? "12" : Array.isArray(value) ? "a list" : [1]

type Path = readonly (string | number)[]

function firstLeaf(value: unknown, test: (leaf: unknown) => boolean, at: Path = []): Path | undefined {
  if (test(value)) return at
  if (Array.isArray(value)) {
    for (const [index, each] of value.entries()) {
      const found = firstLeaf(each, test, [...at, index])
      if (found !== undefined) return found
    }
    return undefined
  }
  if (typeof value === "object" && value !== null)
    for (const [key, each] of Object.entries(value)) {
      const found = firstLeaf(each, test, [...at, key])
      if (found !== undefined) return found
    }
  return undefined
}

function swapped(value: unknown, [step, ...rest]: Path, to: (old: unknown) => unknown): unknown {
  if (step === undefined) return to(value)
  if (Array.isArray(value)) return value.map((each, index) => (index === step ? swapped(each, rest, to) : each))
  const record = value as Readonly<Record<string, unknown>>
  return { ...record, [step]: swapped(record[step], rest, to) }
}

const isRecord = (value: unknown) => typeof value === "object" && value !== null && !Array.isArray(value)

function inside(key: string, value: unknown, what: string, test: (leaf: unknown) => boolean, to: unknown): Case[] {
  const at = firstLeaf(value, test)
  return at === undefined ? [] : [{ key, what, props: { [key]: swapped(value, at, () => to) } }]
}

function casesOf(key: string, property: Property, refusal: (field: string, value: unknown) => string | undefined) {
  const given = property.default as unknown
  const cases: Case[] = [
    { key, what: "null", props: { [key]: null } },
    { key, what: "of the wrong type", props: { [key]: wrongType(given) } },
  ]
  const items = mostItems(property, refusal, key)
  if (Array.isArray(items))
    cases.push(
      { key, what: `at its cap of ${String(items.length)} items`, props: { [key]: items } },
      {
        key,
        what: `past its cap, ${String(items.length + 1)} items`,
        props: { [key]: [...items, items.at(-1)] },
      },
    )
  const text = longestText(property)
  if (typeof text === "string")
    cases.push(
      { key, what: `at its longest, ${String(text.length)} characters`, props: { [key]: text } },
      { key, what: "past its longest", props: { [key]: `${text} Quarterly` } },
    )
  const word = longestWord(property)
  if (typeof word === "string") cases.push({ key, what: "as one long word", props: { [key]: word } })
  const number = largestNumber(property)
  if (typeof number === "number")
    cases.push(
      { key, what: `at its largest, ${String(number)}`, props: { [key]: number } },
      { key, what: "past its largest", props: { [key]: Number.isInteger(number) ? number + 1 : number * 10 } },
    )
  const isText = (leaf: unknown) => typeof leaf === "string"
  const isNumber = (leaf: unknown) => typeof leaf === "number"
  if (property.options === undefined && property.pictures === undefined)
    cases.push(
      ...inside(key, given, "with markup", isText, markup),
      ...inside(key, given, "with control characters", isText, control),
    )
  for (const [what, to] of [
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["1e308", 1e308],
  ] as const)
    cases.push(...inside(key, given, `holding ${what}`, isNumber, to))
  const record = firstLeaf(given, isRecord)
  if (record !== undefined)
    cases.push({
      key,
      what: `with a key it does not know (${unread})`,
      props: { [key]: swapped(given, record, (old) => ({ ...(old as object), [unread]: "x" })) },
    })
  return cases
}

const holds = (value: unknown, test: (leaf: unknown) => boolean): boolean => firstLeaf(value, test) !== undefined
const nonFinite = (leaf: unknown) => typeof leaf === "number" && !Number.isFinite(leaf)
const hasUnread = (leaf: unknown) => isRecord(leaf) && Object.hasOwn(leaf as object, unread)

export function inputBox(name: string, schema: Schema, deck: Deck): Box {
  const refusal = (field: string, value: unknown) => {
    if (stalls.has(name)) return stalls.get(name)
    const drawn = built(name, { [field]: value }, deck)
    if (drawn.kind === "broke") return drawn.note
    return drawn.kind === "refused" && capsField(field, drawn.field) ? drawn.note : undefined
  }

  const cases: Case[] = [
    { key: "", what: "every prop missing", props: {} },
    { key: unread, what: "with a prop it does not know", props: { [unread]: "x" } },
    ...Object.entries(schema).flatMap(([key, property]) => casesOf(key, property as Property, refusal)),
  ]
  const counts = { drawn: 0, refused: 0 }
  const faults: Fault[] = []
  for (const each of cases) {
    const label = each.key === "" || each.key === unread ? each.what : `${each.key} ${each.what}`
    const drawn = built(name, each.props, deck)
    if (drawn.kind === "broke") {
      faults.push({ what: `${label}: throws ${short(drawn.note)}`, input: each.props })
      continue
    }
    if (drawn.kind === "refused") {
      if (each.key === unread || fairRefusal(schema, each.key, drawn.field, drawn.note)) counts.refused += 1
      else
        faults.push({ what: `${label}: refused without naming ${each.key}: ${short(drawn.note)}`, input: each.props })
      continue
    }
    const stored = (drawn.tree.props as doom.Props).origin?.props
    if (holds(stored, hasUnread) || Object.hasOwn(stored ?? {}, unread))
      faults.push({ what: `${label}: drawn, and stores the key ${unread} it never reads`, input: each.props })
    else if (holds(stored, nonFinite))
      faults.push({ what: `${label}: drawn, and stores a number that is not finite`, input: each.props })
    else counts.drawn += 1
  }
  return verdict(
    "Input",
    `${String(cases.length)} inputs`,
    faults,
    `${String(cases.length)} inputs: ${String(counts.drawn)} drawn, ${String(counts.refused)} refused naming their prop or the room they need`,
  )
}
