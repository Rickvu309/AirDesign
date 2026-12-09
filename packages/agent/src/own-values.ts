import * as doom from "@airdesign/doom"

import { type Answer, refused } from "./answer.js"

const readNames = "Read the names variables({}) returns."

const shown = (value: unknown) => (typeof value === "number" ? String(value) : (JSON.stringify(value) ?? String(value)))

function themeHome(name: string): string {
  const color = /^color\.palette\.(.+)$/.exec(name)?.[1]
  if (color !== undefined) return `Set it with colors: { ${color}: "#rrggbb" }.`
  const font = /^font\.(heading|body)$/.exec(name)?.[1]
  if (font !== undefined) return `Set it with fonts: { ${font}: "<family>" }.`
  return "It comes with the style's text styles and shadows; choose a style or variant instead."
}

function takes(name: string): string {
  const kinds = doom.categoryOf(name)?.kinds ?? []
  if (!kinds.includes("number")) return `a ${kinds.join(" or ")}`
  if (doom.valueFault(name, -1) === undefined) return "a number from -100000 to 100000"
  return doom.valueFault(name, 0) === undefined ? "a number from 0 to 100000" : "a number above 0, up to 100000"
}

function nameNote(name: string, fault: NonNullable<ReturnType<typeof doom.valueFault>>, value: unknown): string {
  if (fault === "theme") return `${name} is part of the deck's theme, not its own values. ${themeHome(name)}`
  if (fault === "kind") return `${name} takes ${takes(name)}, not ${shown(value)}.`
  return `${name} is not a variable name. ${readNames}`
}

export function ownValuesRefusal(view: doom.Doom, raw: unknown, known: doom.Variables): Answer | undefined {
  if (raw === undefined) return undefined
  const field = "values"
  if (typeof raw !== "object" || raw === null || Array.isArray(raw) || Object.keys(raw).length === 0)
    return refused("field", {
      field,
      fault: "form",
      form: 'An object of variable name to value, such as { "radius.card": 12 }, or null to clear a name.',
    })
  let after = doom.deckOf(view).values
  for (const [name, value] of Object.entries(raw)) {
    const fault = doom.valueFault(name, value)
    if (fault !== undefined) return refused("field", { field: `${field}.${name}`, note: nameNote(name, fault, value) })
    if (value !== null && !Object.hasOwn(known, name))
      return refused("field", {
        field: `${field}.${name}`,
        note: `${name} is not one of this deck's variables, and values changes only those. ${readNames}`,
      })
    after = doom.withDeckValue(after, name, value as doom.DeckValues[string] | null)
  }
  if (doom.fitsDeckValues(after)) return undefined
  return refused("limit", {
    field,
    note: `A deck holds at most ${String(doom.valueLimits.count)} own values in ${String(doom.valueLimits.bytes)} bytes. Clear names it no longer needs with null.`,
  })
}
