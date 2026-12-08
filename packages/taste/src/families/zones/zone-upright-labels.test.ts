import { describe, expect, it } from "vitest"
import { zoneLayout } from "./zone-layout.js"
import { kitFor } from "../../parts/index.js"
import { styles } from "../../variables/index.js"
import { formats, variablesOf } from "../../variables/index.js"

const parts = [
  { name: "Gate", layer: "Edge" },
  { name: "Servers", layer: "Edge" },
  { name: "Store", layer: "Data" },
].map((part) => ({ ...part, type: "Service", technology: "", does: "" }))

const links = [
  { from: "Gate", to: "Servers", over: "HTTPS" },
  { from: "Servers", to: "Store", over: "SQL" },
]

describe("upright link labels", () => {
  const drawn = (input: Partial<Parameters<typeof zoneLayout>[0]>) => {
    const theme = styles[0]!.theme
    const kit = kitFor({ name: "zone-fixture" }, { theme, variables: variablesOf(theme, formats[0]!.size) })
    const { child } = zoneLayout(
      {
        parts,
        zones: [],
        links,
        limits: { most: 2, across: 2 },
        growth: 1.2,
        routing: "lanes",
        ...input,
        refuse: (field, note) => {
          throw new Error(`${field}: ${note}`)
        },
      },
      kit,
    )
    const found = new Map<string, string>()
    const walk = (node: { readonly name?: string; readonly children?: readonly unknown[] }) => {
      if (node.name?.includes(" to ")) found.set(node.name, JSON.stringify(node))
      for (const each of node.children ?? []) walk(each as typeof node)
    }
    walk(child)
    return found
  }

  it("draws in-column labels like gutter labels when asked, and changes nothing else", () => {
    const muted = drawn({})
    const plain = drawn({ plainLabels: true })
    const label = "Gate to Servers label"
    expect(plain.get(label)).toBeDefined()
    expect(plain.get(label)).not.toBe(muted.get(label))
    for (const name of [...muted.keys()].filter((name) => name !== label)) expect(plain.get(name)).toBe(muted.get(name))
  })
})
