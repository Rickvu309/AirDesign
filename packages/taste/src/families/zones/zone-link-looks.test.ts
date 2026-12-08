import { describe, expect, it } from "vitest"
import { zoneLayout } from "./zone-layout.js"
import { kitFor } from "../../parts/index.js"
import { styles } from "../../variables/index.js"
import { formats, variablesOf } from "../../variables/index.js"

const pod = (name: string) => [
  { name: `${name} service`, layer: "Workloads", zone: `${name} pod`, type: "Workload" },
  { name: `${name} proxy`, layer: "Sidecar proxies", zone: `${name} pod`, type: "Sidecar proxy" },
]

const parts = [
  ...pod("Checkout"),
  ...pod("Payments"),
  { name: "Istiod", layer: "Control plane", type: "Control plane" },
].map((part) => ({ ...part, technology: "", does: "" }))

const zones = [
  { name: "Checkout pod", icon: "" },
  { name: "Payments pod", icon: "" },
]

const links = [
  { from: "Checkout service", to: "Checkout proxy", over: "localhost" },
  { from: "Checkout proxy", to: "Payments proxy", over: "mTLS" },
  { from: "Payments proxy", to: "Payments service", over: "localhost" },
  { from: "Istiod", to: "Checkout proxy", over: "xDS config" },
  { from: "Istiod", to: "Payments proxy", over: "xDS config" },
]

describe("dashed links and in-column path emphasis", () => {
  const arrows = (input: Partial<Parameters<typeof zoneLayout>[0]>) => {
    const theme = styles[0]!.theme
    const kit = kitFor({ name: "zone-fixture" }, { theme, variables: variablesOf(theme, formats[0]!.size) })
    const { child } = zoneLayout(
      {
        parts,
        zones,
        links,
        path: ["Checkout service", "Checkout proxy", "Payments proxy", "Payments service"],
        limits: { most: 3, across: 4 },
        growth: 1,
        routing: "lanes",
        emphasisePath: true,
        ...input,
        refuse: (field, note) => {
          throw new Error(`${field}: ${note}`)
        },
      },
      kit,
    )
    type Drawn = {
      readonly name?: string
      readonly children?: readonly unknown[]
      readonly props?: { readonly stroke?: { readonly dash?: string } }
    }
    const found = new Map<string, Drawn>()
    const walk = (node: Drawn) => {
      if (node.name?.includes(" to ") && !node.name.endsWith(" label")) found.set(node.name, node)
      for (const each of node.children ?? []) walk(each as typeof node)
    }
    walk(child as Drawn)
    return found
  }

  it("dashes the links it is asked to, across columns and within one, and leaves the others as they were", () => {
    const plain = arrows({})
    const dashed = arrows({ dashed: ({ from, to }) => from === "Istiod" || to === "Payments proxy" })
    expect([...dashed.keys()]).toEqual([...plain.keys()])
    for (const [name, line] of dashed) {
      const wanted = name.startsWith("Istiod") || name.endsWith("Payments proxy")
      expect(plain.get(name)?.props?.stroke?.dash).toBe("solid")
      expect(line.props?.stroke?.dash).toBe(wanted ? "dash" : "solid")
      if (!wanted) expect(line).toEqual(plain.get(name))
    }
  })
  it("dots the links it is asked to dot, across columns and within one, and dashes a plain true", () => {
    const dashed = arrows({ dashed: ({ from }) => from === "Istiod" })
    const dotted = arrows({
      dashed: ({ from, to }) => (from === "Istiod" ? "dot" : to === "Payments service" ? true : false),
    })
    for (const [name, line] of dotted) {
      const dash = name.startsWith("Istiod") ? "dot" : name.endsWith("Payments service") ? "dash" : "solid"
      expect(line.props?.stroke?.dash).toBe(dash)
    }
    for (const name of ["Istiod to Checkout proxy", "Istiod to Payments proxy"])
      expect({ ...dotted.get(name), props: { ...dotted.get(name)?.props, stroke: undefined } }).toEqual({
        ...dashed.get(name),
        props: { ...dashed.get(name)?.props, stroke: undefined },
      })
  })
  it("emphasises a path hop between stacked cards in one column, as it does across columns", () => {
    const plain = arrows({ emphasisePath: false })
    const lit = arrows({})
    const hop = "Checkout proxy to Payments proxy"
    expect(JSON.stringify(plain.get(hop))).not.toContain("accent1")
    expect(JSON.stringify(lit.get(hop))).toContain("accent1")
    for (const name of ["Istiod to Checkout proxy", "Istiod to Payments proxy"])
      expect(lit.get(name)).toEqual(plain.get(name))
  })
})
