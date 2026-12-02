import { describe, expect, it } from "vitest"

import { partNameOf, type TemplateNode } from "./block-tree.js"
import { definitions } from "./blocks/block-list.js"
import { kitFor, parts } from "./parts/index.js"
import { movesInFamilyPr, planExceptions } from "./testing/planned-parts/debt.js"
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

function missingParts() {
  return definitions.flatMap((definition) => {
    const { name, forms } = definition
    const required = plannedParts[name]
    if (required === undefined) return []
    const used = new Set<string>()
    const kit = kitFor(definition)
    function visit(node: TemplateNode) {
      const name = partNameOf(node)
      if (name !== undefined) used.add(name)
      node.children?.forEach(visit)
    }
    for (const sample of [{}, ...variantSamples(definition)])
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

  it("places planned parts in a default sample, variant or form, up to the listed debt", () => {
    const deferred = Object.entries(movesInFamilyPr).flatMap(([part, blocks]) =>
      blocks.map((block) => `${part}: ${block}`),
    )
    const exceptions = Object.entries(planExceptions).flatMap(([part, blocks]) =>
      Object.keys(blocks).map((block) => `${part}: ${block}`),
    )
    expect(missingParts().sort()).toEqual([...deferred, ...exceptions].sort())
  })
})
