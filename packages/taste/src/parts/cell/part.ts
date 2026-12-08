import { choice, emphasis, emphases, type Emphasis, text } from "../../block-props.js"
import { cardLayer } from "../card/part.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"

export const cellRoles = ["head", "body", "compact"] as const
export const cellWeights = ["regular", "bold"] as const

const settings = {
  head: { style: "label", color: { var: "text2" }, alignV: "bottom" },
  body: { style: "body2", alignV: "top" },
  compact: { style: "caption", alignV: "top" },
  missing: "—",
} as const

export function cellText({
  name,
  text,
  emphasis,
  role,
  align,
  weight,
}: {
  readonly name: string
  readonly text: string
  readonly emphasis: Emphasis
  readonly role: (typeof cellRoles)[number]
  readonly align: "start" | "end"
  readonly weight: (typeof cellWeights)[number]
}) {
  const body = role !== "head"
  const missing = body && text.trim() === ""
  return textLayer(
    {
      name,
      text: missing ? settings.missing : text,
      emphasis: missing ? "muted" : emphasis,
      align: align === "end" ? "right" : "left",
    },
    {
      ...settings[role],
      fill: true,
      ...(weight === "bold" ? { bold: true } : {}),
      ...(align === "end" && body ? { figures: "tabular" } : {}),
    },
  )
}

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
    ...settings,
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
