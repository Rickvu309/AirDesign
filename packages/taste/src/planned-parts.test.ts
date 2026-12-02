import { describe, expect, it } from "vitest"

import { partNamesOf, type TemplateNode } from "./block-tree.js"
import { definitions } from "./blocks/block-list.js"
import { kitFor, parts } from "./parts/index.js"
import { movesInFamilyPr } from "./testing/planned-parts/debt.js"
import { planDeviations } from "./testing/planned-parts/deviations.js"
import { plannedParts } from "./testing/planned-parts/plan.js"
import { sampleOf } from "./testing/samples.js"

const builtAs: Readonly<Record<string, readonly string[]>> = {
  axis: ["axis", "value-axis"],
  band: ["card"],
  "colour-scale": ["color-scale"],
  "key-value-pair": ["key-value"],
}

const variantOptions: Readonly<Record<string, string>> = {
  numbered: "number",
  unnumbered: "plain",
}

function variantSamples({ name, props, variants }: (typeof definitions)[number]) {
  return variants.flatMap((variant) => {
    const value = variantOptions[variant] ?? variant
    const matches = Object.entries(props).flatMap(([field, prop]) =>
      "options" in prop && Array.isArray(prop.options) && prop.options.includes(value) ? [{ [field]: value }] : [],
    )
    if (matches.length !== 1) throw new Error(`${name}: declare a sample for ${variant}`)
    return matches
  })
}

const additionalInputs: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>> = {
  area: [
    {
      series: [["Orders", [3, 4, 5, 5, 7, 8]]],
      periods: ["2019", "2020", "2021", "2022", "2023", "2024"],
      focus: "Orders",
    },
  ],
  bubble: [{ named: ["Training"] }],
  "resource-plan": [{ bars: "show" }],
  "stat-strip": [
    {
      figures: [
        { figure: "12", label: "Hubs", icon: "map-pin" },
        { figure: "4", label: "Regions", icon: "map" },
        { figure: "8", label: "Markets", icon: "globe" },
      ],
    },
  ],
}

function missingParts() {
  return definitions.flatMap((definition) => {
    const { name, forms } = definition
    const required = plannedParts[name]
    if (required === undefined) return []
    const used = new Set<string>()
    const kit = kitFor(definition)
    function visit(node: TemplateNode) {
      for (const name of partNamesOf(node)) used.add(name)
      node.children?.forEach(visit)
    }
    for (const sample of [{}, ...variantSamples(definition), ...(additionalInputs[name] ?? [])])
      for (const form of forms) visit(definition.build({ ...sampleOf(name), ...sample }, kit, form).frame)
    return required
      .filter((part) => !(builtAs[part] ?? [part]).some((name) => used.has(name)))
      .map((part) => `${part}: ${name}`)
  })
}

describe("the block parts plan", () => {
  it("names registered blocks and maps equivalent parts to registered names", () => {
    const blockNames = new Set<string>(definitions.map(({ name }) => name))
    const partNames = new Set(parts.map(({ name }) => name))
    expect(Object.keys(plannedParts).filter((name) => !blockNames.has(name))).toEqual([])
    expect(
      Object.entries(builtAs).flatMap(([part, names]) =>
        names.filter((name) => !partNames.has(name)).map((name) => `${part}: ${name}`),
      ),
    ).toEqual([])
  })

  it("places planned parts in a sample, variant or form unless listed as debt or a deviation", () => {
    const missing = missingParts()
    const deferred = Object.entries(movesInFamilyPr).flatMap(([part, blocks]) =>
      blocks.map((entry) => `${part}: ${typeof entry === "string" ? entry : entry.block}`),
    )
    const deviations = new Set(
      Object.entries(planDeviations).flatMap(([part, blocks]) =>
        Object.keys(blocks).map((block) => `${part}: ${block}`),
      ),
    )
    expect(
      [...deviations].filter((pair) => !missing.includes(pair)),
      "Remove deviations for parts the block now places or the plan no longer lists.",
    ).toEqual([])
    expect(missing.filter((pair) => !deviations.has(pair)).sort()).toEqual(deferred.sort())
  })
})
