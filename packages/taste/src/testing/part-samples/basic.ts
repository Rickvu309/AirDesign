import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample, SampleNode } from "./sample.js"
import { textCases } from "./text-parts.js"

export function captionSpecimens(kit: Kit): readonly PartSample[] {
  const longTextWidths = { compact: 270, regular: 315, body: 405 }
  const samples: readonly (Case & { readonly text: string | undefined })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "Volume by region", emphasis })),
    ...textCases.map(([hard, text]) => ({ hard, text })),
  ]
  return samples.flatMap(({ hard, ...sample }) =>
    Object.entries(longTextWidths).map(([size, maxW]) => {
      const props = { ...sample, size, ink: "inherit" }
      const at = hard === "Long text" ? ({ sizing: { w: "fill", h: "hug", maxW } } as const) : undefined
      return { props, hard, node: kit.part("caption", props, at) }
    }),
  )
}

export function valueLabelSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & { readonly text: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "+12.4 pts", emphasis })),
    { hard: "Long text", text: "£1,248.75 per year for each active subscription during the contract term" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.flatMap(({ hard, ...sample }) =>
    [
      { size: "regular" },
      sample.text === ""
        ? { size: "regular" }
        : { treatment: "table", weight: sample.emphasis === "emphasised" ? "bold" : "regular" },
      { size: "large" },
    ].map((look, column) => {
      const props = { ...sample, ...look, side: "none", align: "center", ink: "accent", figures: "tabular" }
      return { props, column, hard, node: kit.part("value-label", props) }
    }),
  )
}

export function listItemSpecimens(kit: Kit): readonly PartSample[] {
  const samples: readonly (Case & { readonly text: string | undefined; readonly marker?: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "Card payments\nEmail receipts", emphasis })),
    ...textCases.map(([hard, text]) => ({ hard, text, ...(hard === "Number text" ? { marker: "number" } : {}) })),
  ]
  return samples.flatMap(({ hard, ...sample }) =>
    ["caption", "small", "regular"].map((size) => {
      const props = { ...sample, size }
      return { props, hard, node: kit.part("list-item", props) }
    }),
  )
}

export function noteSpecimens(kit: Kit): readonly PartSample[] {
  const samples: readonly (Case & { readonly text: string | undefined })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "Priorities and pilot agreed", emphasis })),
    ...textCases.map(([hard, text]) => ({ hard, text })),
  ]
  return samples.flatMap(({ hard, ...sample }) =>
    ["small", "regular"].map((size) => {
      const props = { ...sample, size }
      return { props, hard, node: kit.part("note", props) }
    }),
  )
}

const largeBadge = 80
const largeDigit = "{size.48}"

type Badge = {
  readonly text?: unknown
  readonly box?: object
  readonly fills?: readonly object[]
}

function presentedBadge(
  node: SampleNode,
  { large, muted }: { readonly large: boolean; readonly muted: boolean },
): SampleNode {
  const props: Badge = node.props ?? {}
  const text = typeof props.text === "object" ? (props.text as { readonly spans?: readonly object[] }) : undefined
  const spans = text?.spans?.map((span) => ({
    ...span,
    ...(large ? { size: largeDigit } : {}),
    ...(muted ? { color: { var: "background" } } : {}),
  }))
  return {
    ...node,
    props: {
      ...props,
      ...(large && props.box ? { box: { ...props.box, w: largeBadge, h: largeBadge } } : {}),
      ...(muted && props.fills ? { fills: props.fills.map((fill) => ({ ...fill, color: { var: "text2" } })) } : {}),
      ...(spans === undefined ? {} : { text: { ...text, spans } }),
    },
  }
}

export function markerNumberSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & { readonly number: number; readonly emphasis: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ number: 7, emphasis })),
    { hard: "Number text", number: 99, emphasis: "default" },
  ]
  const treatments = [
    { treatment: "axis", size: "regular" },
    { treatment: "badge", size: "regular" },
    { treatment: "badge", size: "large" },
  ]
  return cases.flatMap(({ hard, ...sample }) =>
    treatments.map((treatment) => {
      const props = { ...sample, ...treatment }
      const node = kit.part("marker-number", props)
      const badge = treatment.treatment === "badge"
      const large = treatment.size === "large"
      const muted = sample.emphasis === "muted"
      return {
        hard,
        props,
        node: badge && (large || muted) ? presentedBadge(node, { large, muted }) : node,
      }
    }),
  )
}

export function tagSpecimens(kit: Kit): readonly PartSample[] {
  const samples: readonly (Case & { readonly text: string })[] = [
    { text: "Commercial" },
    { text: "Recommended", emphasis: "emphasised" },
    { text: "25% likely", emphasis: "muted" },
    { hard: "Long text", text: "Commercial operations review" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75", emphasis: "emphasised" },
  ]
  return samples.map(({ hard, ...props }) => ({ props, hard, node: kit.part("tag", props) }))
}
