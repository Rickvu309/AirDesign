import { bytesOf, limits } from "../model/index.js"

import {
  type Definition,
  isRecordList,
  type Item,
  type RecordListSlot,
  type Slot,
  type TextSlot,
} from "./definition.js"
import { at, oneOf, recordOf, refuse } from "./refused.js"

export const lineBreak = /[\n\r\u2028\u2029]/u
const wordCount = (text: string): number => text.split(/\s+/u).filter(Boolean).length

function readText(slot: TextSlot, raw: unknown, field: string): string {
  if (typeof raw !== "string") return refuse("props", field, { code: "text" })
  if (slot.required === true && raw.trim() === "") return refuse("props", field, { code: "filled" })
  if (slot.lines === 1 && lineBreak.test(raw)) return refuse("props", field, { code: "one-line" })
  if (slot.words !== undefined && wordCount(raw) > slot.words)
    return refuse("props", field, { code: "words", most: slot.words })
  return raw
}

export function slotValue(slot: Slot, raw: unknown, field: string): unknown {
  switch (slot.type) {
    case "text":
      return readText(slot, raw, field)
    case "icon":
    case "picture":
      return typeof raw === "string" ? raw : refuse("props", field, { code: "text" })
    case "choice":
      return slot.options.includes(raw as string) ? raw : refuse("props", field, oneOf(slot.options))
    case "list": {
      const least = slot.least ?? 0
      if (!Array.isArray(raw) || raw.length < least || raw.length > slot.most)
        return refuse("props", field, { code: "list", least, most: slot.most })
      if (isRecordList(slot)) return readItems(slot, raw, field)
      return raw.map((item: unknown, index) => readText(slot.of, item, at(field, index)))
    }
  }
}

const ascii = /^[\u0000-\u007f]*$/
const marks = /\p{M}/gu
const keyOf = (key: string): string =>
  ascii.test(key) ? key.toLowerCase() : key.replace(marks, "").normalize("NFD").replace(marks, "").toLowerCase()

function readItem(slot: RecordListSlot, raw: unknown, field: string, spent: { bytes: number }): Item {
  const given = recordOf(raw) ?? refuse("props", field, { code: "object" })
  const names = Object.keys(slot.of)
  for (const name of Object.keys(given))
    if (!Object.hasOwn(slot.of, name)) refuse("props", at(field, name), oneOf(names))
  if (!Object.hasOwn(given, slot.key)) refuse("props", at(field, slot.key), { code: "present" })
  let bytes = 0
  const item = Object.fromEntries(
    names.map((name) => {
      const each = slot.of[name]!
      const value = slotValue(each, Object.hasOwn(given, name) ? given[name] : defaultOf(each), at(field, name))
      bytes += bytesOf(value as string)
      return [name, value as string]
    }),
  )
  if (bytes > limits.valueBytes) refuse("props", field, { code: "bytes", most: limits.valueBytes })
  if ((spent.bytes += bytes) > limits.body) refuse("props", field, { code: "bytes", most: limits.body })
  return item
}

function readItems(slot: RecordListSlot, raw: readonly unknown[], field: string): readonly Item[] {
  const seen = new Set<string>()
  const spent = { bytes: 0 }
  return raw.map((each, index) => {
    const item = readItem(slot, each, at(field, index), spent)
    const key = item[slot.key]!
    const keyField = at(at(field, index), slot.key)
    if (key.trim() === "") refuse("props", keyField, { code: "filled" })
    if (key.length > limits.name) refuse("props", keyField, { code: "name", most: limits.name })
    if (seen.has(keyOf(key))) refuse("props", keyField, { code: "distinct" })
    seen.add(keyOf(key))
    return item
  })
}

export const defaultOf = (slot: Slot): unknown => (slot.type === "picture" ? "" : slot.default)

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
  const values: Record<string, unknown> = {}
  for (const name of names) {
    const slot = definition.props[name]!
    values[name] = slotValue(slot, Object.hasOwn(merged, name) ? merged[name] : defaultOf(slot), name)
  }
  return values
}
