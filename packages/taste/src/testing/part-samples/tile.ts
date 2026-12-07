import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample, SampleNode } from "./sample.js"

type Text = { readonly chars: string; readonly spans: readonly object[] }

function sizeText(node: SampleNode, size: string): SampleNode {
  const { text } = node.props as { readonly text: Text }
  const spans = text.spans.length === 0 ? [{ end: text.chars.length }] : text.spans
  return {
    ...node,
    props: { ...node.props, text: { ...text, spans: spans.map((span: object) => ({ ...span, size })) } },
  }
}

export function tileSpecimens(kit: Kit): readonly PartSample[] {
  const sizes: readonly {
    readonly w: number
    readonly h: number
    readonly inset: `{${string}}`
    readonly labelSize: string
    readonly valueSize: string
  }[] = [
    { w: 248, h: 108, inset: "{space.200}", labelSize: "{size.24}", valueSize: "{size.32}" },
    { w: 312, h: 120, inset: "{space.250}", labelSize: "{size.28}", valueSize: "{size.40}" },
    { w: 450, h: 126, inset: "{space.300}", labelSize: "{size.32}", valueSize: "{size.56}" },
  ]
  const cases: readonly (Case & { readonly surface?: string; readonly label?: string; readonly value?: string })[] = [
    { surface: "neutral", label: "Clothing", value: "126" },
    { emphasis: "emphasised", label: "Clothing", value: "126" },
    { emphasis: "muted", label: "Clothing", value: "126" },
    { hard: "Long text", surface: "neutral", label: "Accessories for cold\u2011weather travel and overnight trips" },
    { hard: "Empty text", surface: "neutral" },
    { hard: "Number text", surface: "neutral", label: "Net sales ($)", value: "1,248.75" },
  ]
  return cases.flatMap(({ hard, surface = "filled", emphasis = "default", label, value }) =>
    sizes.map(({ w, h, inset, labelSize, valueSize }, column) => {
      const props = { surface, emphasis }
      const on = emphasis === "emphasised" ? "accent" : "page"
      const ink = emphasis === "muted" ? "muted" : "default"
      const children = label ? [kit.part("label", { text: label, size: "small", emphasis: ink, on })] : []
      if (value)
        children.push(
          kit.part("label", {
            name: "Value",
            text: value,
            size: "heading-compact",
            figures: "tabular",
            fit: "hug",
            emphasis: ink,
            on,
          }),
        )
      const node = kit.part("tile", props, {
        box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "column",
          gap: "{space.050}",
          padding: { t: 0, r: inset, b: 0, l: inset },
          align: "center-left",
        },
        children,
      })
      const sizedChildren = (node.children ?? []).map((child) =>
        sizeText(child, child.name === "Value" ? valueSize : labelSize),
      )
      return { hard, props, node: { ...node, children: sizedChildren }, column, empty: label === undefined }
    }),
  )
}
