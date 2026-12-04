import type { TemplateNode } from "../block-tree.js"

export function iconLayer(
  name: string,
  icon: string,
  {
    side,
    weight,
    color,
  }: { readonly side: `{${string}}`; readonly weight: `{${string}}`; readonly color: "text" | "text2" },
): TemplateNode {
  const packed = icon.includes("/") && !icon.startsWith("lucide/")
  return {
    type: "shape",
    name,
    props: {
      geometry: { kind: "icon", name: icon.includes("/") ? icon : `lucide/${icon}` },
      box: { x: 0, y: 0, w: side, h: side, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed" },
      ...(packed
        ? {}
        : {
            strokes: [{ kind: "solid", color: { var: color } }],
            stroke: { weight, align: "center", dash: "solid" },
          }),
    },
  }
}
