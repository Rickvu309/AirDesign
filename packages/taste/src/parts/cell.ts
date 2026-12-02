import { choice, emphasis, emphases, type Emphasis, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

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
  return textLayer(
    {
      name,
      text: body && text.trim() === "" ? settings.missing : text,
      emphasis,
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
    role: choice([...cellRoles, "calendar"], "body"),
    align: choice(["start", "end"], "start"),
    weight: choice(cellWeights, "regular"),
  },
  variants: emphases,
  settings,
  build: (props, _settings, children, kit) =>
    props.role === "calendar"
      ? kit.part("card", { name: props.name, emphasis: props.emphasis }, { children })
      : cellText({ ...props, role: props.role }),
})
