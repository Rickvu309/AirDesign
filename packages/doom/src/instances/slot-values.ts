import { bytesOf, definitionLimits, limits } from "../model/index.js"

import {
  type Definition,
  isRecordList,
  type Item,
  type RecordListSlot,
  type Slot,
  type TextSlot,
} from "./definition.js"
import { at, oneOf, recordOf, refuse, unsafe } from "./refused.js"

export const lineBreak = /[\n\r\u2028\u2029]/u
const wordCount = (text: string): number => text.split(/\s+/u).filter(Boolean).length

type Spent = { bytes: number; readonly each: number }

function spentOn(raw: string, field: string, spent: Spent | undefined): void {
  const bytes = raw.length === 0 || raw.length > limits.valueBytes ? raw.length : bytesOf(raw)
  if (bytes > limits.valueBytes) refuse("props", field, { code: "bytes", most: limits.valueBytes })
  if (spent !== undefined && (spent.bytes += bytes + spent.each) >= definitionLimits.bytes)
    refuse("props", field, { code: "bytes", most: definitionLimits.bytes - 1 })
}

function readString(raw: unknown, field: string, spent: Spent | undefined): string {
  if (typeof raw !== "string") return refuse("props", field, { code: "text" })
  spentOn(raw, field, spent)
  return unsafe(raw) ? refuse("props", field, { code: "safe-text" }) : raw
}

function readText(slot: TextSlot, raw: unknown, field: string, spent: Spent | undefined): string {
  const text = readString(raw, field, spent)
  if (slot.required === true && text.trim() === "") return refuse("props", field, { code: "filled" })
  if (slot.lines === 1 && lineBreak.test(text)) return refuse("props", field, { code: "one-line" })
  if (slot.words !== undefined && wordCount(text) > slot.words)
    return refuse("props", field, { code: "words", most: slot.words })
  return text
}

export function slotValue(slot: Slot, raw: unknown, field: string, spent?: Spent): unknown {
  switch (slot.type) {
    case "text":
      return readText(slot, raw, field, spent)
    case "icon":
    case "picture":
      return readString(raw, field, spent)
    case "choice":
      return slot.options.includes(raw as string) ? raw : refuse("props", field, oneOf(slot.options))
    case "list": {
      const least = slot.least ?? 0
      if (!Array.isArray(raw) || raw.length < least || raw.length > slot.most)
        return refuse("props", field, { code: "list", least, most: slot.most })
      if (isRecordList(slot)) return readItems(slot, raw, field, spent)
      return raw.map((item: unknown, index) => readText(slot.of, item, at(field, index), spent))
    }
  }
}

const ascii = /^[\u0000-\u007f]*$/
const marks = /\p{M}/gu
const keyOf = (key: string): string =>
  ascii.test(key) ? key.toLowerCase() : key.replace(marks, "").normalize("NFD").replace(marks, "").toLowerCase()

type Fallback = { readonly value: string; readonly bytes: number }

function readItem(
  slot: RecordListSlot,
  fallbacks: Readonly<Record<string, Fallback>>,
  overhead: number,
  raw: unknown,
  field: string,
  spent: Spent | undefined,
): Item {
  const given = recordOf(raw) ?? refuse("props", field, { code: "object" })
  for (const name of Object.keys(given))
    if (!Object.hasOwn(slot.of, name)) refuse("props", at(field, name), oneOf(Object.keys(slot.of)))
  if (!Object.hasOwn(given, slot.key)) refuse("props", at(field, slot.key), { code: "present" })
  const own = { bytes: 0, each: 0 }
  const item: Record<string, string> = {}
  for (const name in fallbacks) {
    const fallback = fallbacks[name]!
    if (Object.hasOwn(given, name)) item[name] = slotValue(slot.of[name]!, given[name], at(field, name), own) as string
    else {
      item[name] = fallback.value
      own.bytes += fallback.bytes
    }
  }
  if (own.bytes > limits.valueBytes) refuse("props", field, { code: "bytes", most: limits.valueBytes })
  if (spent !== undefined && (spent.bytes += own.bytes + overhead) >= definitionLimits.bytes)
    refuse("props", field, { code: "bytes", most: definitionLimits.bytes - 1 })
  return item
}

function readItems(slot: RecordListSlot, raw: readonly unknown[], field: string, spent: Spent | undefined) {
  const fallbacks: Record<string, Fallback> = {}
  let overhead = 2
  for (const name of Object.keys(slot.of)) {
    const value = defaultOf(slot.of[name]!) as string
    fallbacks[name] = { value, bytes: bytesOf(value) }
    overhead += bytesOf(name) + 6
  }
  const seen = new Set<string>()
  return raw.map((each, index) => {
    const item = readItem(slot, fallbacks, overhead, each, at(field, index), spent)
    const key = item[slot.key]!
    const keyField = at(at(field, index), slot.key)
    if (key.trim() === "") refuse("props", keyField, { code: "filled" })
    if (key.length > limits.name) refuse("props", keyField, { code: "name", most: limits.name })
    const folded = keyOf(key)
    if (seen.has(folded)) refuse("props", keyField, { code: "distinct" })
    seen.add(folded)
    return item
  })
}

export const storedBytes = (block: string, v: number, values: Readonly<Record<string, unknown>>): number =>
  bytesOf(JSON.stringify({ block, v, props: values }))

export const defaultOf = (slot: Slot): unknown => (slot.type === "picture" ? "" : slot.default)

const filled = new WeakMap<Slot, unknown>()

function defaultValue(slot: Slot): unknown {
  if (slot.type !== "list" || !isRecordList(slot)) return defaultOf(slot)
  if (!filled.has(slot)) filled.set(slot, slotValue(slot, slot.default, "default"))
  return filled.get(slot)
}

function presetsFor(definition: Definition, given: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const merged: Record<string, unknown> = {}
  for (const [name, byOption] of Object.entries(definition.variants ?? {})) {
    const chosen = Object.hasOwn(given, name) ? given[name] : defaultOf(definition.props[name]!)
    if (typeof chosen === "string" && Object.hasOwn(byOption, chosen)) Object.assign(merged, byOption[chosen])
  }
  return merged
}

export function slotValues(definition: Definition, raw: unknown): Readonly<Record<string, unknown>> {
  const given = raw === undefined ? {} : (recordOf(raw) ?? refuse("props", "", { code: "object" }))
  const names = Object.keys(definition.props)
  for (const key of Object.keys(given)) if (!Object.hasOwn(definition.props, key)) refuse("props", key, oneOf(names))
  const merged = { ...presetsFor(definition, given), ...given }
  const spent = { bytes: 0, each: 3 }
  const values: Record<string, unknown> = {}
  for (const name of names) {
    const slot = definition.props[name]!
    values[name] = Object.hasOwn(merged, name) ? slotValue(slot, merged[name], name, spent) : defaultValue(slot)
  }
  return values
}
