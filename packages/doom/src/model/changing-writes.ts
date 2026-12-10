import type { Doom, Node, Write } from "./doom.js"
import type { NodeId } from "./ids.js"
import { readWrite } from "./read-write.js"
import { isRefusal } from "./refusal.js"
import { type Theme, type ThemeKey, themeValueAt, withThemeValue } from "./theme.js"
import { type DeckDefinitions, entryOf, isDefinitionWriteKey, withDefinition } from "./deck-definitions.js"
import type { JsonObject } from "./read-kit.js"
import { type DeckValues, isValueWriteKey, valueOf, withDeckValue } from "./deck-values.js"
import { type Hand, handFieldOf, isHandWriteKey, withHandMark } from "./hand-marks.js"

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

function valueAt(values: Values, key: string): unknown {
  if (key.startsWith("theme.")) return themeValueAt(values.theme as Theme, key as ThemeKey)
  if (isDefinitionWriteKey(key)) return (values.definitions as DeckDefinitions | undefined)?.[entryOf(key)] ?? null
  if (isValueWriteKey(key)) return (values.values as DeckValues | undefined)?.[valueOf(key)] ?? null
  if (isHandWriteKey(key)) return (values.hand as Hand | undefined)?.[handFieldOf(key)] ?? null
  return key === "parent" ? values.parent : (values[key] ?? null)
}

function withValue(values: Values, key: string, value: unknown): Values {
  if (isHandWriteKey(key))
    return { ...values, hand: withHandMark(values.hand as Hand | undefined, handFieldOf(key), value as true | null) }
  if (isValueWriteKey(key))
    return { ...values, values: withDeckValue(values.values as DeckValues | undefined, valueOf(key), value as never) }
  if (key.startsWith("theme.")) return { ...values, theme: withThemeValue(values.theme as Theme, key as never, value) }
  if (isDefinitionWriteKey(key)) {
    const definitions = withDefinition(
      values.definitions as DeckDefinitions | undefined,
      entryOf(key),
      value as JsonObject | null,
    )
    return { ...values, definitions }
  }
  return { ...values, [key]: value }
}

const propertyOf = (prop: string) =>
  prop.startsWith("theme")
    ? "theme"
    : isDefinitionWriteKey(prop)
      ? "definitions"
      : isValueWriteKey(prop)
        ? "values"
        : isHandWriteKey(prop)
          ? "hand"
          : prop

export function changingWrites(doom: Doom, writes: readonly Write[]): readonly Write[] {
  const now = new Map<NodeId, Values>()
  const judged = new Map<Write, string>()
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
    if (read.prop.startsWith("theme.") && values.theme === undefined) return true
    if (sameValue(valueAt(values, read.prop), read.value))
      return (read.prop === "origin" || read.prop === "bound") && read.base !== undefined
    now.set(write.node, withValue(values, read.prop, read.value))
    judged.set(write, propertyOf(read.prop))
    return true
  })
  const changed = kept.filter((write) => {
    const property = judged.get(write)
    if (property === undefined || (property === "parent" && detached.has(write.node))) return true
    const was = doom.nodes.get(write.node) as Values
    return !sameValue(valueAt(was, property), valueAt(now.get(write.node)!, property))
  })
  return changed
}
