import type { Doom, Node, Write } from "./doom.js"
import type { NodeId } from "./ids.js"
import type { PropName, WriteKey } from "./props.js"
import { readWrite } from "./read-write.js"
import { isRefusal } from "./refusal.js"
import { type Theme, themeValueAt, withThemeValue } from "./theme.js"
import { type DeckDefinitions, withDefinition } from "./deck-definitions.js"
import type { JsonObject } from "./read-kit.js"
import { type DeckValues, withDeckValue } from "./deck-values.js"
import { type Film, withFilmEntry } from "./film.js"
import { type Hand, withHandMark } from "./hand-marks.js"
import { type Cell, cellOf, unclassified } from "./cell-kinds.js"
import { holderOf } from "./read-write.js"

type Values = Readonly<Record<string, unknown>>

const plain = (value: object) => {
  const kind = Object.getPrototypeOf(value) as unknown
  return kind === Object.prototype || kind === null
}

export function sameValue(one: unknown, two: unknown): boolean {
  if (one === two) return true
  if (typeof one !== "object" || typeof two !== "object" || one === null || two === null)
    return Number.isNaN(one) && Number.isNaN(two)
  if (Array.isArray(one) || Array.isArray(two)) {
    if (!Array.isArray(one) || !Array.isArray(two) || one.length !== two.length) return false
    for (let at = 0; at < one.length; at += 1) if (!sameValue(one[at], two[at])) return false
    return true
  }
  const left = one as Values
  const right = two as Values
  let leftCount = 0
  for (const key in left) {
    if (!Object.hasOwn(left, key)) continue
    const value = left[key]
    if (value === undefined) continue
    leftCount += 1
    if (!sameValue(value, right[key])) return false
  }
  let rightCount = 0
  for (const key in right) {
    if (!Object.hasOwn(right, key)) continue
    if (right[key] !== undefined) rightCount += 1
  }
  return leftCount === rightCount && (leftCount > 0 || (plain(left) && plain(right)))
}

export function cellValue(values: Values, key: WriteKey): unknown {
  const cell = cellOf(key)
  switch (cell.kind) {
    case "theme":
      return themeValueAt(values.theme as Theme, cell.key)
    case "definition":
      return (values.definitions as DeckDefinitions | undefined)?.[cell.entry] ?? null
    case "value":
      return (values.values as DeckValues | undefined)?.[cell.name] ?? null
    case "film":
      return (values.film as Readonly<Record<string, unknown>> | undefined)?.[cell.entry] ?? null
    case "mark":
      return (values.hand as Hand | undefined)?.[cell.field] ?? null
    case "parent":
      return values.parent
    case "field":
    case "whole":
    case "type":
    case "link":
    case "binding":
      return values[key] ?? null
    default:
      return unclassified(cell)
  }
}

function withValue(values: Values, key: WriteKey, cell: Cell, value: unknown): Values {
  switch (cell.kind) {
    case "mark":
      return { ...values, hand: withHandMark(values.hand as Hand | undefined, cell.field, value as true | null) }
    case "value":
      return { ...values, values: withDeckValue(values.values as DeckValues | undefined, cell.name, value as never) }
    case "film":
      return { ...values, film: withFilmEntry(values.film as Film | undefined, cell.entry, value) }
    case "theme":
      return { ...values, theme: withThemeValue(values.theme as Theme, cell.key, value) }
    case "definition":
      return {
        ...values,
        definitions: withDefinition(
          values.definitions as DeckDefinitions | undefined,
          cell.entry,
          value as JsonObject | null,
        ),
      }
    case "field":
    case "whole":
    case "type":
    case "parent":
    case "link":
    case "binding":
      return { ...values, [key]: value }
    default:
      return unclassified(cell)
  }
}

export function changingWrites(doom: Doom, writes: readonly Write[]): readonly Write[] {
  const now = new Map<NodeId, Values>()
  const judged = new Map<Write, PropName>()
  const detached = new Set<NodeId>()
  const kept = writes.filter((write) => {
    const values: Values | undefined = now.get(write.node) ?? (doom.nodes.get(write.node) as Node | undefined)
    if (values === undefined) return true
    const read = readWrite(write, doom)
    if (isRefusal(read)) return true
    if (read.prop === "type") return false
    if (read.prop !== "parent" && values.parent === null) {
      detached.add(write.node)
      return true
    }
    const cell = cellOf(read.prop)
    if (cell.kind === "theme" && values.theme === undefined) return true
    if (sameValue(cellValue(values, read.prop), read.value))
      return (cell.kind === "link" || cell.kind === "binding") && read.base !== undefined
    now.set(write.node, withValue(values, read.prop, cell, read.value))
    judged.set(write, holderOf(cell))
    return true
  })
  const changed = kept.filter((write) => {
    const property = judged.get(write)
    if (property === undefined || (property === "parent" && detached.has(write.node))) return true
    const was = doom.nodes.get(write.node) as Values
    return !sameValue(cellValue(was, property), cellValue(now.get(write.node)!, property))
  })
  return changed
}
