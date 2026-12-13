import { describe, expect, it } from "vitest"
import { zoneLayout, type ZonePart } from "./zone-layout.js"
import { kitFor } from "../../parts/index.js"
import { styles } from "../../variables/index.js"
import { formats, variablesOf } from "../../variables/index.js"

const parts: readonly ZonePart[] = [
  { name: "Router", layer: "Routing", type: "Router", technology: "", does: "Picks a cell" },
  { name: "Cell 1 API", layer: "Service", type: "Service", technology: "", does: "Takes orders" },
  { name: "Cell 2 API", layer: "Service", type: "Service", technology: "", does: "Takes orders" },
]

function cards(form: "slide" | "poster", shaded?: readonly string[]) {
  const theme = styles[0]!.theme
  const kit = kitFor({ name: "zone-fixture" }, { theme, variables: variablesOf(theme, formats[0]!.size) })
  const { child } = zoneLayout(
    {
      parts,
      zones: [],
      links: [],
      limits: { most: 2, across: 2 },
      growth: 1,
      routing: "lanes",
      form,
      ...(shaded === undefined ? {} : { shaded }),
      refuse: (field, note) => {
        throw new Error(`${field}: ${note}`)
      },
    },
    kit,
  )
  const found = new Map<string, unknown>()
  const walk = (node: unknown): void => {
    if (typeof node !== "object" || node === null) return
    const { name, props, children } = node as {
      name?: unknown
      props?: { fills?: unknown; strokes?: unknown }
      children?: unknown
    }
    if (typeof name === "string" && parts.some((part) => part.name === name))
      found.set(name, { fills: props?.fills, strokes: props?.strokes })
    if (Array.isArray(children)) for (const each of children) walk(each)
  }
  walk(child)
  return found
}

describe("shaded zone cards", () => {
  it.each(["slide", "poster"] as const)("marks only the named cards on a %s", (form) => {
    const plain = cards(form)
    const shaded = cards(form, ["Cell 2 API"])
    expect(shaded.get("Cell 2 API")).not.toEqual(plain.get("Cell 2 API"))
    expect(shaded.get("Cell 1 API")).toEqual(plain.get("Cell 1 API"))
    expect(shaded.get("Router")).toEqual(plain.get("Router"))
  })

  it.each(["slide", "poster"] as const)("draws the same %s when nothing is shaded", (form) => {
    expect(JSON.stringify([...cards(form, [])])).toBe(JSON.stringify([...cards(form)]))
  })
})
