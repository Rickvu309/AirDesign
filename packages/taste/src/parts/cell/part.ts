import { choice, emphasis, emphases, text } from "../../block-props.js"
import { cardLayer } from "../card-layer.js"
import { definePart } from "../define-part.js"
import { cellRoles, cellWeights, cellSettings, cellText } from "../cell-text.js"

export const cell = definePart({
  name: "cell",
  group: "container",
  tier: "simple",
  props: {
    name: text("Cell"),
    text: text(""),
    emphasis,
    role: choice([...cellRoles, "calendar", "quadrant", "grid-slot"], "body"),
    align: choice(["start", "end"], "start"),
    weight: choice(cellWeights, "regular"),
  },
  variants: emphases,
  settings: {
    ...cellSettings,
    calendar: { fill: "background2", outline: "accent1", weight: "{part.cell.calendar.weight}" },
    quadrant: { fill: { var: "background2" }, outline: { var: "accent1" }, weight: "{part.cell.quadrant.weight}" },
  },
  build: ({ name, text, emphasis, role, align, weight }, { calendar, quadrant }, content) => {
    if (role === "calendar") return cardLayer({ name, emphasis }, calendar, content)
    if (role === "grid-slot") return { type: "frame", name, children: content }
    if (role === "quadrant") {
      const { fill, outline, weight } = quadrant
      return {
        type: "frame",
        name,
        props: {
          fills: [{ kind: "solid", color: fill }],
          strokes: emphasis === "emphasised" ? [{ kind: "solid", color: outline }] : [],
          stroke: { weight, align: "inside", dash: "solid" },
        },
        children: content,
      }
    }
    return cellText({ name, text, emphasis, role, align, weight })
  },
})
