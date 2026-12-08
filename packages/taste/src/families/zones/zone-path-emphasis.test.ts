import { describe, expect, it } from "vitest"
import { zoneLayout } from "./zone-layout.js"
import { kitFor } from "../../parts/index.js"
import { styles } from "../../variables/index.js"
import { formats, variablesOf } from "../../variables/index.js"

const parts = [
  { name: "Client", layer: "Edge" },
  { name: "Gateway", layer: "Subnet" },
  { name: "Worker", layer: "Subnet" },
  { name: "Store", layer: "Data" },
].map((part) => ({ ...part, type: "Service", technology: "Go", does: "Handles requests" }))

const zones = [{ name: "Subnet", icon: "" }]

const links = [
  { from: "Client", to: "Gateway", over: "TLS" },
  { from: "Client", to: "Worker", over: "TCP" },
  { from: "Gateway", to: "Store", over: "SQL" },
]

describe("emphasised path", () => {
  const arrows = (input: Partial<Parameters<typeof zoneLayout>[0]>) => {
    const theme = styles[0]!.theme
    const kit = kitFor({ name: "zone-fixture" }, { theme, variables: variablesOf(theme, formats[0]!.size) })
    const { child } = zoneLayout(
      {
        parts,
        zones,
        links,
        path: ["Client", "Gateway", "Store"],
        limits: { most: 3, across: 2 },
        growth: 1.5,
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

  it("draws the path's links emphasised when asked, and leaves the others as they were", () => {
    const plain = arrows({})
    const lit = arrows({ emphasisePath: true })
    for (const name of ["Client to Gateway", "Gateway to Store"]) {
      expect(plain.get(name)).not.toContain("accent1")
      expect(lit.get(name)).toContain("accent1")
    }
    for (const name of ["Client to Worker"]) expect(lit.get(name)).toBe(plain.get(name))
  })

  it("draws a poster's path thick without a steps panel when asked", () => {
    const lit = arrows({ form: "poster", growth: 1, emphasisePath: true, routing: "automatic" })
    for (const name of ["Client to Gateway", "Gateway to Store"]) expect(lit.get(name)).toContain("accent1")
    expect(lit.get("Client to Worker")).not.toContain("accent1")
    expect([...lit.keys()].some((name) => name.startsWith("Step"))).toBe(false)
  })
})
