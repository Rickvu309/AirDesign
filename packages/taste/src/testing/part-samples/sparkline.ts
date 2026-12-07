import { columnFrame, originBox, type Place, type TemplateNode } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const sizes: readonly {
  readonly size: string
  readonly width: number | `{${string}}`
  readonly height: `{${string}}`
}[] = [
  { size: "word", width: "{part.sparkline.word.width}", height: "{part.sparkline.word.height}" },
  { size: "small", width: 304, height: "{part.sparkline.height.small}" },
  { size: "regular", width: 384, height: "{part.sparkline.height}" },
]

const points: readonly (readonly [number, number])[] = [
  [0, 0.52],
  [0.14, 0.46],
  [0.29, 0.49],
  [0.43, 0.4],
  [0.57, 0.43],
  [0.71, 0.32],
  [0.86, 0.28],
  [1, 0.22],
]

const cases: readonly (Case & { readonly label: string })[] = [
  ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "On-time delivery" })),
  { hard: "Long text", label: "Orders delivered on the promised day across all regions" },
  { hard: "Empty text", label: "" },
  { hard: "Number text", label: "96.1%" },
]

const fixed = { w: "fixed", h: "fixed" } as const
const targetHeight = 28

export function sparklineSpecimens(kit: Kit): readonly PartSample[] {
  const place = (x: number, y: number, w: number, h: number, sizing: Place["sizing"] = fixed): Place => ({
    absolute: true,
    box: { ...originBox(w, h), x, y },
    sizing,
  })
  const area = (baseline: number) =>
    kit.part("area", {
      name: "Emphasis",
      points: points.map(([x, y]) => [x, y, baseline]),
      emphasis: "emphasised",
      shade: "dark",
    })
  return cases.flatMap(({ hard, emphasis = "default", label }) =>
    sizes.map(({ size, width, height }, column) => {
      const w = typeof width === "number" ? width : kit.number(width)
      const h = kit.number(height)
      const top = label === "" ? 0 : hard === "Long text" ? 60 : 32
      const reference = size === "word" || label === "" ? null : 0.78
      const targetTop = reference === null ? 0 : top + h * reference - targetHeight / 2
      const specimenHeight = Math.max(top + h, targetTop + targetHeight)
      const props = { emphasis, size, points, reference }
      const chart = kit.part("sparkline", props, place(0, top, w, h))
      return {
        hard,
        props,
        column,
        empty: label === "",
        node: columnFrame("Trend specimen", { box: originBox(472, specimenHeight), sizing: fixed }, [
          ...(label === ""
            ? []
            : [
                kit.part(
                  "label",
                  { name: "Measure", text: label, size: "caption" },
                  place(0, 0, 340, 0, { w: "fixed", h: "hug" }),
                ),
              ]),
          emphasis === "emphasised"
            ? { ...chart, children: [area(reference ?? 1), ...(chart.children as readonly TemplateNode[])] }
            : chart,
          ...(reference === null
            ? []
            : [
                kit.part(
                  "label",
                  { name: "Target", text: "Target", size: "caption", emphasis: "muted", alignV: "center" },
                  place(w, targetTop, 72, targetHeight),
                ),
              ]),
        ]),
      }
    }),
  )
}
