import { choice, emphasis, emphases, iconOrNone, text } from "../block-props.js"
import type { TemplateProps } from "../block-tree.js"
import { definePart } from "./define-part.js"

export const pictogramUnit = definePart({
  name: "pictogram-unit",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Pictogram unit"),
    icon: iconOrNone(""),
    shape: choice(["circle", "square"], "circle"),
    emphasis,
  },
  variants: emphases,
  settings: {
    size: "{part.pictogram-unit.size}",
    edge: "{part.pictogram-unit.edge}",
    colors: { default: "accent1", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, icon, shape, emphasis }, { size, edge, colors }) => {
    const color = { var: colors[emphasis] }
    const shapes = { circle: { kind: "ellipse" }, square: { kind: "rect" } } satisfies Record<
      typeof shape,
      TemplateProps["geometry"]
    >
    const outlined = icon !== "" || emphasis === "muted"
    return {
      type: "shape",
      name,
      props: {
        box: { x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        geometry: icon === "" ? shapes[shape] : { kind: "icon", name: icon.includes("/") ? icon : `lucide/${icon}` },
        fills: outlined ? [] : [{ kind: "solid", color }],
        ...(outlined
          ? {
              strokes: [{ kind: "solid", color }],
              stroke: { weight: edge, align: "inside", dash: "solid" },
            }
          : {}),
      },
    }
  },
})
