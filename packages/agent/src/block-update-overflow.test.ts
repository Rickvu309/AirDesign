import { sameValue, type Doom } from "@airdesign/doom"
import { blocks, style } from "@airdesign/taste"
import { expect, it } from "vitest"

import { agent, storeTheme } from "./testing/block-size.js"

function longerNames(name: string, suffix: string) {
  const defaults = Object.fromEntries(
    Object.entries(blocks().find((entry) => entry.name === name)!.props).map(([key, prop]) => [key, prop.default]),
  )
  const names = new Set<string>()
  JSON.stringify(defaults, (key, value: unknown) => {
    if (key === "name" && typeof value === "string") names.add(value)
    return value
  })
  return Object.fromEntries(
    Object.entries(defaults)
      .map(([key, value]) => [
        key,
        JSON.parse(JSON.stringify(value), (_, inner: unknown) =>
          typeof inner === "string" && names.has(inner) ? `${inner}${suffix}` : inner,
        ) as unknown,
      ])
      .filter(([key, value]) => !sameValue(value, defaults[key as string])),
  )
}

it.each([
  { name: "component-view", format: "wide", suffix: " Customer Identity Gateway Federation Service" },
  { name: "component-view", format: "standard", suffix: " Hub Gateway Federation" },
  { name: "system-landscape", format: "standard", suffix: " Hub Platform" },
])(
  "refuses an update to $name ($format) with the words insert refuses the same props with",
  async ({ name, format, suffix }) => {
    const by = agent(format === "wide" ? { w: 1920, h: 1080 } : { w: 1440, h: 1080 })
    const { fields } = await by.execute(`createDeck(${JSON.stringify({ format })})`)
    const { deck, slides } = fields as { deck: string; slides: string[] }
    storeTheme(by.decks as Map<unknown, Doom>, deck, style("consulting")!.theme, "consulting")
    const props = longerNames(name, suffix)
    const at = { kind: "block", block: name, parent: slides[0], box: { x: 120, y: 280 } }
    const inserted = await by.execute(`insert(${JSON.stringify({ ...at, ...props })})`, deck)
    expect(inserted.ok).toBe(false)
    const placed = await by.execute(`insert(${JSON.stringify(at)})`, deck)
    expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
    const target = (placed.fields as { result: string }).result
    const before = await by.execute(`get({ target: "${target}" }).box`, deck)
    const updated = await by.execute(`update(${JSON.stringify({ target, props })})`, deck)
    expect(updated.ok).toBe(false)
    const note = (fields: unknown) => String((fields as { note: string }).note).replace(/^.*?at line \d+: /, "")
    expect(note(updated.fields)).toBe(note(inserted.fields))
    const after = await by.execute(`get({ target: "${target}" }).box`, deck)
    expect(after.fields).toEqual(before.fields)
  },
)
