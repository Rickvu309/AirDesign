import { type TemplateNode, originBox } from "../tree/index.js"

export function iconLayer(
  name: string,
  icon: string,
  {
    side,
    weight,
    color,
  }: {
    readonly side: `{${string}}`
    readonly weight: `{${string}}`
    readonly color: "text" | "text2" | "accent1" | "accent2" | "background"
  },
): TemplateNode {
  const packed = icon.includes("/") && !icon.startsWith("lucide/")
  return {
    type: "shape",
    name,
    props: {
      geometry: { kind: "icon", name: icon.includes("/") ? icon : `lucide/${icon}` },
      box: originBox(side, side),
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
