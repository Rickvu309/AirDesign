import { choice, emphasis, emphases, icon, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const iconSizes = ["small", "medium", "large"] as const

export const iconBadge = definePart({
  name: "icon-badge",
  group: "media",
  tier: "simple",
  props: {
    name: text("Icon"),
    icon: icon("lightbulb"),
    size: choice(iconSizes, "medium"),
    shape: choice(["circle", "square"], "circle"),
    emphasis,
  },
  variants: emphases,
  settings: {
    sizes: {
      small: "{part.icon-badge.size.small}",
      medium: "{part.icon-badge.size.medium}",
      large: "{part.icon-badge.size.large}",
    },
    insets: {
      small: "{part.icon-badge.inset.small}",
      medium: "{part.icon-badge.inset.medium}",
      large: "{part.icon-badge.inset.large}",
    },
    radii: { circle: "{part.icon-badge.radius.circle}", square: "{part.icon-badge.radius.square}" },
    weight: "{part.icon-badge.weight}",
    fills: { default: "background2", emphasised: "accent1", muted: "background2" },
    inks: { default: "text", emphasised: "background", muted: "text2" },
  },
  build: ({ name, icon, size, shape, emphasis }, { sizes, insets, radii, weight, fills, inks }) => {
    const side = sizes[size]
    const inset = insets[size]
    return {
      type: "frame",
      name,
      props: {
        box: { x: 0, y: 0, w: side, h: side, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        radius: radii[shape],
        fills: [{ kind: "solid", color: { var: fills[emphasis] } }],
        layout: { mode: "row", gap: 0, padding: { t: inset, r: inset, b: inset, l: inset }, align: "center-center" },
      },
      children: [
        {
          type: "shape",
          name: `${name} glyph`,
          props: {
            geometry: { kind: "icon", name: icon.includes("/") ? icon : `lucide/${icon}` },
            sizing: { w: "fill", h: "fill" },
            strokes: [{ kind: "solid", color: { var: inks[emphasis] } }],
            stroke: { weight, align: "center", dash: "solid" },
          },
        },
      ],
    }
  },
})
