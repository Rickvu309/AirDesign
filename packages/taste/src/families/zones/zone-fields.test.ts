import { describe, expect, it } from "vitest"
import { zoneLayout, type Zone, type ZonePart } from "./zone-layout.js"
import { zoneFills } from "./zone-field.js"
import { kitFor } from "../../parts/index.js"
import { styles } from "../../variables/index.js"
import { formats, variablesOf } from "../../variables/index.js"

type Drawn = {
  readonly name?: string
  readonly props?: {
    readonly fills?: readonly { readonly color?: { readonly var?: string } }[]
    readonly strokes?: readonly { readonly opacity?: unknown }[]
  }
  readonly children?: readonly Drawn[]
}

const banded: readonly ZonePart[] = [
  { name: "Router", layer: "Routing", type: "Router", technology: "", does: "Picks a cell" },
  { name: "API 1", layer: "Service", zone: "Cell 1", type: "Service", technology: "", does: "Takes orders" },
  { name: "API 2", layer: "Service", zone: "Cell 2", type: "Service", technology: "", does: "Takes orders" },
]

const nested: readonly ZonePart[] = [
  { name: "Browser", layer: "Internet", type: "", technology: "", does: "Opens the shop" },
  { name: "Gateway", layer: "Public", type: "", technology: "", does: "Routes requests" },
  { name: "Orders", layer: "Private", type: "", technology: "", does: "Finds orders" },
]

function draw(
  parts: readonly ZonePart[],
  zones: readonly Zone[],
  links: readonly { from: string; to: string; over: string }[],
  form: "slide" | "poster",
  fields: boolean,
  format = formats[0]!,
) {
  const theme = styles[0]!.theme
  const kit = kitFor({ name: "zone-fixture" }, { theme, variables: variablesOf(theme, format.size) })
  return zoneLayout(
    {
      parts,
      zones,
      links,
      limits: { most: 3, across: 2 },
      growth: 1,
      routing: "lanes",
      form,
      fields,
      refuse: (field, note) => {
        throw new Error(`${field}: ${note}`)
      },
    },
    kit,
  ).child as Drawn
}

function find(root: Drawn, name: string, trail: readonly Drawn[] = []): readonly Drawn[] | undefined {
  if (root.name === name) return [...trail, root]
  for (const child of root.children ?? []) {
    const found = find(child, name, [...trail, root])
    if (found !== undefined) return found
  }
  return undefined
}

const paper = (node: Drawn | undefined) => node?.props?.fills?.some((fill) => fill.color?.var === "background2")
const outlined = (node: Drawn | undefined) => (node?.props?.strokes ?? []).length > 0

describe("zone fields", () => {
  const links = [
    { from: "Router", to: "API 1", over: "HTTPS" },
    { from: "Router", to: "API 2", over: "HTTPS" },
  ]
  const cells = [
    { name: "Cell 1", icon: "" },
    { name: "Cell 2", icon: "" },
  ]

  it("draws each band as a paper field with a tab, holding its own cards", () => {
    const drawn = draw(banded, cells, links, "slide", true)
    for (const [cell, part] of [
      ["Cell 1", "API 1"],
      ["Cell 2", "API 2"],
    ] as const) {
      const field = find(drawn, `${cell} field`)?.at(-1)
      expect(paper(field)).toBe(true)
      expect(outlined(field)).toBe(false)
      expect(paper(find(drawn, `${cell} tab`)?.at(-1))).toBe(true)
      expect(find(drawn, part)?.some((each) => each.name === `${cell} field`)).toBe(true)
    }
  })

  it("draws a zone that holds zones as one outline and the zones inside as fields", () => {
    const zones = [
      { name: "Order network", icon: "lock" },
      { name: "Public", within: "Order network", icon: "lock" },
      { name: "Private", within: "Order network", icon: "lock" },
    ]
    const drawn = draw(
      nested,
      zones,
      [
        { from: "Browser", to: "Gateway", over: "HTTPS" },
        { from: "Gateway", to: "Orders", over: "HTTPS" },
      ],
      "slide",
      true,
    )
    expect(paper(find(drawn, "Public field")?.at(-1))).toBe(true)
    expect(paper(find(drawn, "Private field")?.at(-1))).toBe(true)
    expect(outlined(find(drawn, "Order network edge")?.at(-1))).toBe(true)
    expect(find(drawn, "Order network icon")).toBeUndefined()
    expect(find(drawn, "Public icon")).toBeUndefined()
  })

  it("draws the 4:3 slide in the same fields as the wide one", () => {
    const standard = formats.find(({ name }) => name === "standard")!
    const drawn = draw(banded, cells, links, "slide", true, standard)
    expect(paper(find(drawn, "Cell 1 field")?.at(-1))).toBe(true)
    expect(paper(find(drawn, "Cell 2 tab")?.at(-1))).toBe(true)
  })

  it("ends its levels with the plain slide, a tighter one and the earlier drawing, and adds none for an over-long word", () => {
    for (const format of formats) {
      const theme = styles[0]!.theme
      const kit = kitFor({ name: "zone-fixture" }, { theme, variables: variablesOf(theme, format.size) })
      for (const props of [{ name: "Router" }, { name: "word ".repeat(200) }]) {
        const [plain, tight, last] = zoneFills(kit, props).slice(-3)
        expect(plain).toBe(kit)
        expect(tight!.number("{gap.group}")).toBeLessThan(kit.number("{gap.group}"))
        expect(tight!.number("{sizing.zoneService.stepLines}")).toBe(2)
        expect(last!.number("{sizing.zoneService.fields}")).toBe(0)
      }
      expect(zoneFills(kit, { name: "x".repeat(200) })).toEqual([])
    }
  })

  it("leaves the poster as it was", () => {
    expect(JSON.stringify(draw(banded, cells, links, "poster", true))).toBe(
      JSON.stringify(draw(banded, cells, links, "poster", false)),
    )
  })
})
