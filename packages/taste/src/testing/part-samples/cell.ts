import type { Kit } from "../../parts/index.js"
import type { Case, PartSample } from "./sample.js"

const sizes = [
  { width: 264, fontSize: "{size.22}", top: 21 },
  { width: 328, fontSize: "{size.28}", top: 16 },
  { width: 408, fontSize: "{size.36}", top: 10 },
]

export function cellSpecimens(kit: Kit): readonly PartSample[] {
  const text = "Enterprise"
  const cases: readonly (Case & { readonly text: string; readonly align?: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text })),
    { hard: "Long text", text: "Delivery exceptions that prevent a booked slot" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75", align: "end" },
  ]
  return cases.flatMap(({ hard, text, emphasis = "default", align = "start" }) =>
    sizes.map(({ width, fontSize, top }, column) => {
      const props = { emphasis, text, align }
      const entry = kit.part("cell", { ...props, name: "Entry" })
      const words = entry.props!.text as { readonly chars: string; readonly spans: readonly object[] }
      const spans = words.spans.length || words.chars === "" ? words.spans : [{ end: words.chars.length }]
      const node = {
        type: "frame",
        name: "Cell outline",
        props: {
          box: { x: 0, y: 0, w: width, h: hard === "Long text" ? 116 : 68, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          layout: { mode: "column", gap: 0, align: "top-left", padding: { t: top, r: 14, b: 0, l: 14 } },
          strokes: [{ kind: "solid", color: { var: "text2" }, opacity: 0.28 }],
          stroke: { weight: 1, align: "inside", dash: "solid" },
        },
        children: [
          {
            ...entry,
            props: { ...entry.props, text: { ...words, spans: spans.map((span) => ({ ...span, size: fontSize })) } },
          },
        ],
      }
      return { hard, props, node, column, empty: hard === "Empty text" }
    }),
  )
}
