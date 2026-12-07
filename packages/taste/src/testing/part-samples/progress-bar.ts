import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const sizes: readonly { readonly size: string; readonly width: number; readonly height: `{${string}}` }[] = [
  { size: "thin", width: 256, height: "{part.progress-bar.height.thin}" },
  { size: "small", width: 352, height: "{part.progress-bar.height.small}" },
  { size: "regular", width: 504, height: "{part.progress-bar.height}" },
]

const cases: readonly (Case & { readonly share: number; readonly label: string })[] = [
  { emphasis: "default", share: 0.42, label: "42%" },
  { emphasis: "emphasised", share: 0.72, label: "72%" },
  { emphasis: "muted", share: 1, label: "100%" },
  { hard: "Long text", share: 0.58, label: "58% · Supplier audits across all regions" },
  { hard: "Empty text", share: 0, label: "" },
  { hard: "Number text", share: 0.9825, label: "98.25%" },
]

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const padding = { t: 0, r: 0, b: 0, l: 0 }
const labelGap = 12

export function progressBarSpecimens(kit: Kit): readonly PartSample[] {
  return cases.flatMap(({ hard, emphasis = "default", share, label }) =>
    sizes.map(({ size, width, height }, column) => {
      const thickness = kit.number(height)
      const props = { emphasis, size, share }
      const empty = label === ""
      return {
        hard,
        props,
        column,
        empty,
        node: {
          type: "frame",
          name: "Progress toward target",
          props: {
            box: box(0, 0, width, 0),
            sizing: { w: "fixed", h: "hug" },
            layout: { mode: "column", gap: labelGap, padding, align: "top-left" },
          },
          children: [
            ...(empty
              ? []
              : [
                  kit.part(
                    "label",
                    { name: "Share of target", text: label, size: "caption", emphasis },
                    {
                      sizing: { w: "fill", h: "hug" },
                    },
                  ),
                ]),
            kit.part("progress-bar", props, {
              box: box(0, 0, width, thickness),
              sizing: { w: "fill", h: "fixed" },
            }),
          ],
        },
      }
    }),
  )
}
