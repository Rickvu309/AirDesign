import { spellingDistance, quote } from "../../tree/index.js"
import { figureCaps, figureFacts as f } from "./facts.js"
import { exact, fail, isRecord, listed } from "./scene-read.js"
import type { Pin, Triple } from "./scene.js"

const nearest = (wanted: string, names: readonly string[]) => {
  const low = wanted.toLowerCase()
  const score = (name: string) =>
    name.toLowerCase().includes(low) || low.includes(name.toLowerCase()) ? 0 : spellingDistance(low, name.toLowerCase())
  return [...names]
    .sort((a, b) => score(a) - score(b) || a.localeCompare(b))
    .slice(0, f.suggestions)
    .map((name) => `${quote(name)}`)
}

const labelRule = /^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N} .,'()/#&+:;%?!-]*[\p{L}\p{M}\p{N}.)%?!])?$/u

export function readHighlight(raw: unknown, names: readonly string[]): string | undefined {
  if (raw === undefined || raw === "") return undefined
  if (typeof raw === "string" && names.includes(raw)) return raw
  return fail(
    "highlight",
    `highlight names a part or a group, or is empty; ${quote(String(raw))} is neither: it could be ${listed(nearest(String(raw), names))}`,
  )
}

const isPoint = (value: unknown): value is Triple =>
  Array.isArray(value) &&
  value.length === f.triple &&
  value.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= f.reach)

export function readPins(raw: unknown, names: readonly string[], studio = false): readonly Pin[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length > figureCaps.pins)
    return fail(
      "pins",
      `pins is a list of up to ${String(figureCaps.pins)} { on: a part's name, label }: name the parts the slide is about`,
    )
  return raw.map((pin: unknown, at) => {
    const label = `pin ${String(at + 1)}`
    if (!isRecord(pin)) return fail("pins", `${label} is { on: a part's name, label }`)
    if (studio) exact(pin, "pins", ["on", "label", "at"], `${label} takes on, label and at`)
    else exact(pin, "pins", ["on", "label"], `${label} takes on and label`)
    if (typeof pin.on !== "string" || !names.includes(pin.on))
      return fail(
        "pins",
        `${label} sits on a part by its name; ${quote(String(pin.on))} is not one: it could be ${listed(nearest(String(pin.on), names))}`,
      )
    if (typeof pin.label !== "string" || pin.label.length > f.labelLength || !labelRule.test(pin.label))
      return fail(
        "pins",
        `${label} label is 1 to ${String(f.labelLength)} letters, digits, spaces and . , ' ( ) / # & + : ; % ? ! -, ending with a letter, digit or . ) % ? !`,
      )
    if (raw.slice(0, at).some((other: unknown) => isRecord(other) && other.on === pin.on))
      return fail("pins", `${label} names ${quote(pin.on)} again: give each part one label`)
    if (pin.at === undefined) return { on: pin.on, label: pin.label }
    if (!isPoint(pin.at))
      return fail(
        "pins",
        `${label} at is a point [x, y, z] on ${quote(pin.on)} in its own shape's units, each from -${String(f.reach)} to ${String(f.reach)}`,
      )
    return { on: pin.on, label: pin.label, at: pin.at }
  })
}
