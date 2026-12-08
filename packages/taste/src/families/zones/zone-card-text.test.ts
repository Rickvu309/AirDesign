import { describe, expect, it } from "vitest"
import { zoneLayout, type ZonePart } from "./zone-layout.js"
import { kitFor } from "../../parts/index.js"
import { styles } from "../../variables/index.js"
import { formats, variablesOf } from "../../variables/index.js"

const parts: readonly ZonePart[] = [
  { name: "Current API", text: "Order API", layer: "Current", type: "Service", technology: "Spring", does: "A2" },
  { name: "Target API", text: "Order API", layer: "Target", type: "Service", technology: "Spring", does: "A2" },
  { name: "Store", layer: "Target", type: "Database", technology: "PostgreSQL", does: "A3" },
]

function drawnTexts(form: "slide" | "poster", cards: "bracketed" | "labelled") {
  const theme = styles[0]!.theme
  const kit = kitFor({ name: "zone-fixture" }, { theme, variables: variablesOf(theme, formats[0]!.size) })
  const { child } = zoneLayout(
    {
      parts,
      zones: [],
      links: [],
      limits: { most: 2, across: 2 },
      growth: 1.5,
      routing: "lanes",
      form,
      cards,
      refuse: (field, note) => {
        throw new Error(`${field}: ${note}`)
      },
    },
    kit,
  )
  return [...JSON.stringify(child).matchAll(/"chars":"((?:[^"\\]|\\.)*)"/g)].map(([, chars]) => chars).join("\n")
}

describe("zone card text", () => {
  it.each([
    ["slide", "bracketed"],
    ["slide", "labelled"],
    ["poster", "labelled"],
  ] as const)("draws a part's text in place of its name on %s %s cards", (form, cards) => {
    const drawn = drawnTexts(form, cards)
    expect(drawn.match(/Order API/g)?.length).toBeGreaterThanOrEqual(2)
    expect(drawn).not.toContain("Current API")
    expect(drawn).not.toContain("Target API")
    expect(drawn).toContain("Store")
  })
})
