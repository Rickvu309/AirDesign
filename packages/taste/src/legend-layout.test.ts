import { expect, it } from "vitest"

import type { TemplateNode } from "./block-tree.js"
import { definitions } from "./blocks/block-list.js"
import { type Kit } from "./parts/define-part.js"
import { kitFor } from "./parts/index.js"
import { sampleOf } from "./testing/samples.js"

const sampleParts: ReadonlySet<string> = new Set([
  "area",
  "arrow",
  "bar",
  "bubble",
  "heat-cell",
  "line",
  "map-pin",
  "pictogram-unit",
  "point",
  "rating",
  "segment",
  "status-mark",
  "step-line",
  "swatch",
  "target-mark",
])
const placedPart = Symbol("placed part")
type Placed = TemplateNode & { readonly [placedPart]?: string }

function isSample(node: Placed): boolean {
  const part = node[placedPart]
  if (part !== undefined) return sampleParts.has(part)
  return (
    node.children !== undefined &&
    !node.children.some((child: Placed) => child[placedPart] === "label") &&
    node.children.some(isSample)
  )
}

const isPair = (sample: Placed, label: Placed) => isSample(sample) && label[placedPart] === "label"

const isRow = (node: Placed) => {
  const layout = node.props?.layout
  return typeof layout === "object" && layout.mode === "row"
}
const isInline = (node: Placed) => node.props?.plot === undefined && node.props?.cell === undefined
const isInlinePair = (node: Placed) => {
  const [sample, label, ...rest] = node.children ?? []
  return (
    node[placedPart] === undefined &&
    isRow(node) &&
    isInline(node) &&
    sample !== undefined &&
    label !== undefined &&
    rest.length === 0 &&
    isInline(sample) &&
    isInline(label) &&
    isPair(sample, label)
  )
}

const keyName = /\b(?:key|legend|swatch)\b/i

function keysIn(node: Placed, insideKey = false): readonly string[] {
  if (node[placedPart] !== undefined) return node[placedPart] === "swatch" ? [node.name] : []
  const namedKey = insideKey || keyName.test(node.name)
  const children = node.children ?? []
  const rowSamples = isRow(node)
    ? children.filter((sample, index) => {
        const label = children[index + 1]
        return label !== undefined && isPair(sample, label)
      })
    : []
  const namedPair = rowSamples.some((sample) => namedKey || keyName.test(sample.name))
  const repeated = rowSamples.filter(isInline).length >= 2 || children.filter(isInlinePair).length >= 2
  return [...(namedPair || repeated ? [node.name] : []), ...children.flatMap((child) => keysIn(child, namedKey))]
}

const debt = [
  { file: "area.ts", blocks: ["area"], reason: "swatchKey pairs band or stack fills with series names." },
  { file: "composition-bar.ts", blocks: ["composition-bar"], reason: "swatchKey names the ordered segment fills." },
  { file: "diverging-bar.ts", blocks: ["diverging-bar"], reason: "swatchKey names the diverging ramp's responses." },
  {
    file: "gap-analysis.ts",
    blocks: ["gap-analysis"],
    reason: "swatchKey explains current and target beside the reading note.",
  },
  { file: "mekko.ts", blocks: ["mekko"], reason: "swatchKey names component fills." },
  {
    file: "risk-matrix.ts",
    blocks: ["risk-matrix"],
    reason: "The risk column uses swatchKey's entries for the three ramps.",
  },
  { file: "tornado.ts", blocks: ["tornado"], reason: "swatchKey identifies the two scenario tones." },
  { file: "waffle.ts", blocks: ["waffle"], reason: "swatchKey names the categories and keys the empty remainder." },
  {
    file: "dot-plot.ts",
    blocks: ["dot-plot"],
    reason: "The series key pairs rings and solid points with their names.",
  },
  {
    file: "fan-chart.ts",
    blocks: ["fan-chart"],
    reason: "The side key pairs each prediction band fill with its coverage.",
  },
  { file: "radar.ts", blocks: ["radar"], reason: "The profile key names solid and dashed lines." },
  { file: "pictogram.ts", blocks: ["pictogram"], reason: "The mark key explains what a unit represents." },
  {
    file: "scorecard.ts",
    blocks: ["scorecard"],
    reason: "The scale key pairs status lights or ratings with their meanings.",
  },
  {
    file: "answer-marks.ts",
    blocks: ["competitor-grid", "feature-matrix"],
    reason: "The answer key names the rating symbols in use.",
  },
  {
    file: "measure-history.ts",
    blocks: ["kpi-dashboard", "sparkline-table"],
    reason: "The caution key explains a missed target beside the note.",
  },
  {
    file: "sequence-diagram.ts",
    blocks: ["sequence-diagram"],
    reason: "The message key explains the different arrow treatments.",
  },
  {
    file: "survival-curve.ts",
    blocks: ["survival-curve"],
    reason: "The risk rows key line treatments by arm, and the source area keys the censor tick.",
  },
  {
    file: "target-against-actual.ts",
    blocks: ["target-against-actual"],
    reason: "The actual bar and target tick have their own labels.",
  },
  {
    file: "calendar-heat-map.ts",
    blocks: ["calendar-heat-map"],
    reason: "A labelled no-record swatch sits beside the color scale.",
  },
  {
    file: "bubble-map.ts",
    blocks: ["bubble-map"],
    reason: "The size key explains bubble diameters with example values.",
  },
  {
    file: "rollout-map.ts",
    blocks: ["rollout-map"],
    reason: "The optional launch site key places a pin sample below the phase scale.",
  },
]
const extraSamples: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "rollout-map": { sites: [["London", -0.128, 51.507]] },
}

it("lays out a key with the legend part, up to the listed debt", () => {
  const found = new Map<string, Set<string>>()
  for (const block of definitions) {
    const kit = kitFor(block)
    const tracked: Kit = {
      ...kit,
      part(name, props, place) {
        return { ...kit.part(name, props, place), [placedPart]: name }
      },
    }
    for (const form of block.forms) {
      for (const props of [{}, sampleOf(block.name), extraSamples[block.name]].filter((props) => props !== undefined)) {
        for (const key of keysIn(block.build(props, tracked, form).frame)) {
          const names = found.get(block.name) ?? new Set<string>()
          names.add(key)
          found.set(block.name, names)
        }
      }
    }
  }
  const reached = Object.fromEntries([...found].map(([block, names]) => [block, [...names].sort()]))
  expect(Object.keys(reached).sort(), JSON.stringify({ found: reached, listed: debt }, null, 2)).toEqual(
    debt.flatMap(({ blocks }) => blocks).sort(),
  )
})

it("recognizes repeated inline samples even when their frame names omit key", () => {
  const part = (name: string): Placed => ({ type: "shape", name, [placedPart]: name })
  const props = { layout: { mode: "row", gap: 0, align: "center-left", padding: { t: 0, r: 0, b: 0, l: 0 } } } as const
  const row = (name: string, children: readonly Placed[]): Placed => ({ type: "frame", name, props, children })
  const entries = row("Series", [
    row("North", [part("point"), part("label")]),
    row("South", [part("line"), part("label")]),
  ])
  expect(keysIn(entries)).toEqual(["Series"])
  expect(keysIn(row("Series", [part("point"), part("label"), part("line"), part("label")]))).toEqual(["Series"])
  expect(keysIn({ ...entries, [placedPart]: "legend" })).toEqual([])
  expect(keysIn(row("Value key", [part("color-scale"), part("label")]))).toEqual([])
  expect(keysIn(row("Text key", [part("label"), part("label")]))).toEqual([])
  expect(keysIn(row("Photo key", [part("marker-number"), part("note")]))).toEqual([])
})
