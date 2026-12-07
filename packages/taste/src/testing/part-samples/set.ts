import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const box = (w: number, h = 0) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const sizes = [
  [80, "caption"],
  [96, "body2"],
  [112, "regular"],
] as const

export function setSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & { readonly text?: string; readonly detail?: string })[] = [
    { text: "Vans" },
    { text: "Vans", emphasis: "emphasised" },
    { text: "Vans", emphasis: "muted" },
    { hard: "Long text", text: "Vans", detail: "Electric vehicles leased to regional delivery fleets" },
    { hard: "Empty text" },
    { hard: "Number text", text: "1,248" },
  ]
  return cases.flatMap(({ hard, text, detail, emphasis = "default" }) =>
    sizes.map(([diameter, size], column) => {
      const props = { emphasis }
      const children = text
        ? [
            kit.part("label", {
              text,
              size,
              weight: "bold",
              fit: "hug",
              figures: hard === "Number text" ? "tabular" : "default",
              emphasis: emphasis === "muted" ? "muted" : "default",
            }),
          ]
        : []
      const circle = kit.part("set", props, {
        box: box(diameter, diameter),
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "row", gap: 0, padding: flat, align: "center-center" },
        children,
      })
      const node = detail
        ? {
            type: "frame",
            name: "Labelled set",
            props: {
              sizing: { w: "hug", h: "hug" },
              layout: { mode: "column", gap: 8, padding: flat, align: "center-center" },
            },
            children: [
              circle,
              kit.part(
                "label",
                { text: detail, size: "caption", align: "center" },
                { box: box(280), sizing: { w: "fixed", h: "hug" } },
              ),
            ],
          }
        : circle
      return { hard, props, node, column, empty: text === undefined }
    }),
  )
}
