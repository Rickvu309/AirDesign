import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample, SampleNode } from "./sample.js"

const scales = [0.75, 1, 1.5]
const width = 352
const height = 120
const reach = 96
const gap = 6
const labelGap = 8

const cases: readonly (Case & { readonly fill?: string; readonly text?: string })[] = [
  { fill: "ring" },
  { emphasis: "emphasised" },
  { emphasis: "muted" },
  { hard: "Long text", text: "Manual identity checks pending" },
  { hard: "Empty text", text: "" },
  { hard: "Number text", text: "1,248.75" },
]

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" } as const
const absolute = (x: number, y: number, w: number, h: number) => ({
  absolute: true as const,
  box: box(x, y, w, h),
  sizing: fixed,
})

function guide(name: string, x: number, y: number, w: number): SampleNode {
  return {
    type: "shape",
    name,
    props: {
      ...absolute(x, y - 1, w, 2),
      geometry: { kind: "rect" },
      fills: [{ kind: "solid", color: { var: "text2" }, opacity: 0.28 }],
    },
  }
}

export function pointSpecimens(kit: Kit): readonly PartSample[] {
  const size = kit.number("{part.point.size}")
  return cases.flatMap(({ hard, text, ...sample }) =>
    scales.map((scale, column) => {
      const labelled = Boolean(text)
      const props = { ...sample, ...(text === undefined ? {} : { text }), treatment: hard ? "label" : "dot" }
      const diameter = size * scale
      const radius = diameter / 2
      const x = width / 2
      const y = labelled ? height / 2 + 20 : height / 2
      const clear = radius + gap
      const dot = kit.part(
        "point",
        labelled ? { name: "Point" } : props,
        absolute(x - radius, y - radius, diameter, diameter),
      )
      const label = labelled
        ? [
            {
              type: "frame",
              name: "Point label",
              props: {
                ...absolute(-12, 0, width + 24, y - radius - labelGap),
                layout: { mode: "column", gap: 0, align: "bottom-center", padding: { t: 0, r: 0, b: 0, l: 0 } },
              },
              children: [kit.part("point", props)],
            },
          ]
        : []
      return {
        hard,
        props,
        column,
        empty: hard === "Empty text",
        node: {
          type: "frame",
          name: "Point on guide",
          props: { box: box(0, 0, width, height), sizing: fixed },
          children: [
            guide("Guide left", x - reach, y, reach - clear),
            guide("Guide right", x + clear, y, reach - clear),
            dot,
            ...label,
          ],
        },
      }
    }),
  )
}
