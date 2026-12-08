import { choice, emphasis, emphases, text } from "../../block-props.js"
import { plotPart } from "../../block-tree.js"
import { definePart } from "../define-part.js"

export const row = definePart({
  name: "row",
  group: "container",
  tier: "simple",
  props: { name: text("Row"), rule: choice(["bottom", "none", "plot"], "bottom"), emphasis },
  variants: emphases,
  settings: {
    weight: "{part.row.weight}",
    inks: {
      default: { color: "{part.row.color}" },
      emphasised: { color: { var: "accent1" } },
      muted: { color: "{part.row.color}", opacity: "{part.row.faded}" },
    },
  },
  build: ({ name, emphasis, rule }, { weight, inks }, content) =>
    rule === "plot"
      ? plotPart(name, content)
      : {
          type: "frame",
          name,
          ...(rule === "none"
            ? {}
            : {
                props: {
                  strokes: [{ kind: "solid" as const, ...inks[emphasis] }],
                  stroke: { weight, align: "inside" as const, dash: "solid" as const, sides: { b: weight } },
                },
              }),
          children: content,
        },
})
