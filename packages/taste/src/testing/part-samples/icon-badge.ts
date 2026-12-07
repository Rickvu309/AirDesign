import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const labelWidth = 384

export function iconBadgeSpecimens(kit: Kit): readonly PartSample[] {
  const treatments = ["default", "emphasised", "muted"].map((emphasis) => ({
    emphasis,
    icon: "calendar-clock",
    shapes: ["circle", "square"],
  }))
  const contexts = [
    { hard: "Long text", icon: "file-check", label: "Review supporting documents before sending customs paperwork" },
    { hard: "Empty text", icon: "map-pin" },
    { hard: "Number text", icon: "package-check", label: "1,248 shipments cleared" },
  ]
  const cases: readonly (Case & {
    readonly icon: string
    readonly shapes?: readonly string[]
    readonly label?: string
  })[] = [...treatments, ...contexts]
  return cases.flatMap(({ hard, emphasis = "default", icon, shapes = ["circle"], label }) =>
    ["small", "medium", "large"].map((size, column) => {
      const props = { emphasis, size }
      const children = shapes.map((shape) => kit.part("icon-badge", { ...props, name: `${shape} badge`, icon, shape }))
      if (label)
        children.push(
          kit.part(
            "label",
            { text: label, size: "small" },
            {
              box: { x: 0, y: 0, w: labelWidth, h: 0, rotation: 0, flipH: false, flipV: false },
              sizing: { w: "fixed", h: "hug" },
            },
          ),
        )
      return {
        hard,
        props,
        column,
        node: {
          type: "frame",
          name: "Badge examples",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "row",
              gap: 24,
              align: "center-left",
              padding: { t: 0, r: 0, b: 0, l: 0 },
            },
          },
          children,
        },
      }
    }),
  )
}
