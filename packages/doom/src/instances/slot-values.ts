import type { Definition, Slot, TextSlot } from "./definition.js"
import { at, oneOf, recordOf, refuse } from "./refused.js"

const lineBreak = /[\n\r\u2028\u2029]/u
const wordCount = (text: string): number => text.split(/\s+/u).filter(Boolean).length

export const patternOf = (pattern: string): RegExp => new RegExp(`^(?:${pattern})$`, "u")

function readText(slot: TextSlot, raw: unknown, field: string): string {
  if (typeof raw !== "string") return refuse("props", field, { code: "text" })
  if (slot.required === true && raw.trim() === "") return refuse("props", field, { code: "filled" })
  if (slot.lines === 1 && lineBreak.test(raw)) return refuse("props", field, { code: "one-line" })
  if (slot.words !== undefined && wordCount(raw) > slot.words)
    return refuse("props", field, { code: "words", most: slot.words })
  if (slot.pattern !== undefined && raw !== "" && !patternOf(slot.pattern).test(raw))
    return refuse("props", field, { code: "pattern", pattern: slot.pattern })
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
      return raw.map((item: unknown, index) => readText(slot.of, item, at(field, index)))
    }
  }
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
