import { describe, expect, it } from "vitest"

import { partNamesOf, type TemplateNode } from "./tree/index.js"
import { causeAndEffect } from "./blocks/explain/cause-and-effect/block.js"
import { dependencyMap } from "./blocks/explain/dependency-map/block.js"
import { howItWorks } from "./blocks/explain/how-it-works/block.js"
import { definitions } from "./catalog/block-list.js"
import { kitFor, parts } from "./parts/index.js"
import { planDeviations } from "./testing/planned-parts/deviations.js"
import { plannedParts } from "./testing/planned-parts/plan.js"
import { samplePictures } from "./testing/sample-pictures.js"
import { nearbyOfferings, sampleOf } from "./testing/samples.js"

const builtAs: Readonly<Record<string, readonly string[]>> = {
  axis: ["axis", "value-axis"],
  band: ["card"],
  "colour-scale": ["color-scale"],
  "key-value-pair": ["key-value"],
}

const optionalParts: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "cause-and-effect": {
    causes: causeAndEffect.props.causes.default.map((cause, at) => (at === 0 ? { ...cause, evidence: "" } : cause)),
  },
  "dependency-map": {
    items: dependencyMap.props.items.default.map((item) =>
      item.rank === "3"
        ? { ...item, layer: "Shared services" }
        : item.rank === "4"
          ? { ...item, status: "unresolved" }
          : item,
    ),
  },
  "how-it-works": {
    steps: howItWorks.props.steps.default.map((step, at) => ({
      ...step,
      icon: ["credit-card", "coins", "chart-line", "landmark"][at],
    })),
  },
  layers: { groups: [{ name: "Platform", from: "Data", to: "Infrastructure" }] },
  "worked-example": { errorStep: "5y + 2 = 3y + 2 + 8" },
}

const logo = samplePictures["logo-react.png"]
const additionalInputs: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>> = {
  area: [
    {
      series: [["Orders", [3, 4, 5, 5, 7, 8]]],
      periods: ["2019", "2020", "2021", "2022", "2023", "2024"],
      focus: "Orders",
    },
  ],
  bubble: [{ named: ["Training"] }],
  "competitor-grid": [{ logos: [{ company: "Ours", picture: logo }] }],
  "dot-plot": [{ join: "gap" }],
  contact: [
    {
      people: [
        {
          name: "Maya Chen",
          role: "Engagement partner",
          phone: "+44 20 7946 0321",
          email: "maya@fathom.example",
          picture: samplePictures["artemis-ii-koch.jpg"],
        },
      ],
    },
  ],
  "customer-quote": [{ logo }],
  "head-to-head": [{ focus: "On-time deliveries (%, higher)", leftLogo: logo }],
  "positioning-map": [nearbyOfferings],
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
  scorecard: [
    {
      scale: "lights",
      rows: [
        ["Initiative", "Status"],
        ["Pilot", "+"],
        ["Launch", "!"],
        ["Handoff", "−"],
      ],
    },
  ],
  "test-result": [{ controlPicture: logo, sampleRatioMismatch: "yes" }],
  "trade-off-scale": [{ labels: "numbered" }],
  "vendor-shortlist": [
    {
      vendors: [
        { name: "First", logo, score: "4" },
        { name: "Second", score: "3" },
      ],
    },
  ],
}

const placementSamples: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "callout-box": { icon: "triangle-alert" },
  "message-with-support": {
    supports: [
      { heading: "Strong demand", body: "", icon: "shopping-basket" },
      { heading: "Similar costs", body: "", icon: "coins" },
      { heading: "Ready supply", body: "", icon: "truck" },
    ],
  },
  "problem-and-solution": {
    pairs: [
      { problem: "Callers wait at peak hours", solution: "Offer callbacks at peak hours\nStaff the Monday queue" },
    ],
  },
  question: { lead: "Section 2" },
  recommendation: { status: "Decision due 14 May" },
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
    const sample = sampleOf(name)
    const examples = [
      sample,
      ...definition.variants.map((variant) => sampleOf(name, variant)),
      ...(additionalInputs[name] ?? []).map((input) => ({ ...sample, ...input })),
    ]
    const optional = placementSamples[name] ?? optionalParts[name]
    if (optional !== undefined) examples.push({ ...sample, ...optional })
    for (const example of examples) for (const form of forms) visit(definition.build(example, kit, form).frame)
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

  it("places planned parts in a sample, variant or form unless listed as a deviation", () => {
    const missing = missingParts()
    const deviations = new Set(
      Object.entries(planDeviations).flatMap(([part, blocks]) =>
        Object.keys(blocks).map((block) => `${part}: ${block}`),
      ),
    )
    expect(
      [...deviations].filter((pair) => !missing.includes(pair)),
      "Remove deviations for parts the block now places or the plan no longer lists.",
    ).toEqual([])
    expect(missing.filter((pair) => !deviations.has(pair)).sort()).toEqual([])
  })
})
