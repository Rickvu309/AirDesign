import { type Emphasis } from "../tree/index.js"
import { textLayer } from "./text-layer.js"

export const cellRoles = ["head", "body", "compact"] as const

export const cellWeights = ["regular", "bold"] as const

export const cellSettings = {
  head: { style: "label", color: { var: "text2" }, alignV: "bottom" },
  body: { style: "body2", alignV: "top" },
  compact: { style: "caption", alignV: "top" },
  missing: "n/a",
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
      text: missing ? cellSettings.missing : text,
      emphasis: missing ? "muted" : emphasis,
      align: align === "end" ? "right" : "left",
    },
    {
      ...cellSettings[role],
      fill: true,
      ...(weight === "bold" ? { bold: true } : {}),
      ...(align === "end" && body ? { figures: "tabular" } : {}),
    },
  )
}
