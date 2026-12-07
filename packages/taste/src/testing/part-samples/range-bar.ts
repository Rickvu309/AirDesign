import type { Place } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const sizes = [
  { width: 300, thickness: 18 },
  { width: 378, thickness: 30 },
  { width: 456, thickness: 46 },
]
const dates = ["12 Feb", "26 Feb"]
const cases: readonly (Case & { readonly label?: string; readonly ends: readonly string[] })[] = [
  { emphasis: "default", ends: dates },
  { emphasis: "emphasised", ends: dates },
  { emphasis: "muted", ends: dates },
  { hard: "Long text", label: "Contract renewal across all regional suppliers", ends: dates },
  { hard: "Empty text", ends: [] },
  { hard: "Number text", ends: ["$1,248.75", "$2,705.40"] },
]

const fixed = { w: "fixed", h: "fixed" } as const
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const at = (x: number, y: number, w: number, h: number): Place => ({
  absolute: true,
  box: box(x, y, w, h),
  sizing: fixed,
})

export function rangeBarSpecimens(kit: Kit): readonly PartSample[] {
  const gap = kit.number("{part.range-bar.gap}")
  const tickWidth = kit.number("{part.reference-line.weight}")
  return cases.flatMap(({ hard, label, emphasis = "default", ends }) =>
    sizes.map(({ width, thickness }, column) => {
      const top = label ? 78 : 0
      const marks = ends.length > 0
      const tickTop = top + (marks ? 32 : 0)
      const fillTop = top + (marks ? 40 : 8)
      const fillBottom = fillTop + thickness - 2 * gap
      const inset = 12
      const span = width - 2 * inset
      const props = { emphasis, edges: "flush" }
      const caption = (name: string, text: string, x: number, y: number, w: number, h: number, align = "left") =>
        kit.part("label", { name, text, size: "caption", align }, at(x, y, w, h))
      return {
        hard,
        column,
        props,
        empty: !marks,
        node: {
          type: "frame",
          name: "Interval with endpoint marks",
          props: { box: box(0, 0, width, fillTop + thickness), sizing: fixed },
          children: [
            ...(label ? [caption("Range name", label, inset, 2, span, 56)] : []),
            ...ends.map((text, index) =>
              caption(
                index === 0 ? "Low endpoint" : "High endpoint",
                text,
                inset + (index * span) / 2,
                top + 2,
                span / 2,
                28,
                index === 0 ? "left" : "right",
              ),
            ),
            kit.part("range-bar", props, at(inset, fillTop - gap, span, thickness)),
            ...[inset, width - inset - tickWidth].map((x, index) =>
              kit.part(
                "reference-line",
                { name: index === 0 ? "Start tick" : "End tick", orientation: "vertical", treatment: "axis" },
                at(x, tickTop, tickWidth, fillBottom - tickTop),
              ),
            ),
          ],
        },
      }
    }),
  )
}
