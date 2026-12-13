import { type TemplateNode, counts, drawBlock, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import type { Marked } from "../../../families/figures/index.js"

type Flat = readonly [number, number]

const spot = (name: string, [x, y]: Flat): TemplateNode => ({
  type: "frame",
  name,
  props: { box: { ...originBox(0, 0), x, y }, absolute: true, sizing: { w: "fixed", h: "fixed" } },
  children: [],
})

const path = counts({ places: 1e4 })
const share = (value: number, low: number, span: number) =>
  String(Math.round(((value - low) / span) * path.places) / path.places)

function arcLayer(name: string, points: readonly Flat[], height: number, box: Marked["label"]): TemplateNode {
  const { x: x0, y: y0, w, h } = box
  const d = points.map(([x, y], at) => `${at ? "L" : "M"}${share(x, x0, w)} ${share(y, y0, h)}`).join("")
  return drawBlock({
    type: "shape",
    name,
    props: {
      geometry: { kind: "path", d },
      plot: { x: [x0, x0 + w], y: [height - y0 - h, height - y0] },
      fills: [],
      strokes: [{ kind: "solid", color: { var: "text2" } }],
      stroke: { weight: "{part.leader-line.weight}", align: "center", dash: "solid" },
    },
  })
}

export function dimensionLayers(kit: Kit, { text, label, strokes, arc, arcBox }: Marked, id: string, height: number) {
  const lines = strokes.flatMap(({ from, to, start, end }, at): readonly TemplateNode[] => {
    const [first, last] = [`Dimension start: ${id} ${String(at + 1)}`, `Dimension end: ${id} ${String(at + 1)}`]
    return [
      spot(first, from),
      spot(last, to),
      kit.part("leader-line", {
        name: `Dimension line: ${id} ${String(at + 1)}`,
        from: first,
        to: last,
        fromSite: "c",
        toSite: "c",
        start: start ? "arrow" : "none",
        end: end ? "arrow" : "none",
        backing: "drawing",
        emphasis: "default",
      }),
    ]
  })
  return [
    ...lines,
    ...(arc === undefined || arcBox === undefined ? [] : [arcLayer(`Dimension arc: ${id}`, arc, height, arcBox)]),
    kit.part(
      "label",
      { name: `Dimension: ${id}`, text, size: "body2", align: "center", fit: "hug", backdrop: "page" },
      {
        box: { ...originBox(label.w, label.h), x: label.x, y: label.y },
        absolute: true,
        sizing: { w: "fixed", h: "hug" },
      },
    ),
  ]
}
