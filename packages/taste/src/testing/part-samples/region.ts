import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const sizes = [84, 132, 168]
const cases: readonly (Case & { readonly name: string; readonly fill: string; readonly edge?: string })[] = [
  { name: "Central region", fill: "sequential 3", edge: "map" },
  { name: "Central region", fill: "sequential 3", edge: "map", emphasis: "emphasised" },
  { name: "Context region", fill: "land", edge: "map", emphasis: "muted" },
  { name: "Central distribution and fulfilment area", fill: "sequential 3", hard: "Long text" },
  { name: "", fill: "missing", edge: "map", hard: "Empty text" },
  { name: "36.4%", fill: "sequential 3", hard: "Number text" },
]

const markHeight = (width: number) => Math.round(width * 0.48)
const groundHeight = markHeight(Math.max(...sizes))
const box = (w: number, h: number) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const padding = { t: 0, r: 0, b: 0, l: 0 }

export function regionSpecimens(kit: Kit): readonly PartSample[] {
  return cases.flatMap(({ hard, ...props }) =>
    sizes.map((width, column) => {
      const shape = kit.part("region", props, { box: box(width, markHeight(width)) })
      const mark = {
        type: "frame",
        name: "Region ground",
        props: {
          box: box(width, groundHeight),
          sizing: { w: "fixed", h: "fixed" },
          fills: [{ kind: "solid", color: "{color.surface.default}" }],
          layout: { mode: "column", align: "bottom-center", gap: 0, padding },
        },
        children: [shape],
      }
      const wraps = hard === "Long text"
      const label = kit.part(
        "label",
        {
          name: "Region label",
          text: props.emphasis === "emphasised" ? `**${props.name}**` : props.name,
          emphasis: props.emphasis === "muted" ? "muted" : "default",
          size: "caption",
          align: "center",
          fit: wraps ? "wrap" : "hug",
        },
        wraps ? { box: box(210, 0), sizing: { w: "fixed", h: "hug" } } : {},
      )
      return {
        hard,
        props,
        column,
        empty: props.name === "",
        node: {
          type: "frame",
          name: "Region specimen",
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: { mode: "column", align: "top-center", gap: 6, padding },
          },
          children: props.name === "" ? [mark] : [mark, label],
        },
      }
    }),
  )
}
