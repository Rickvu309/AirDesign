import { choice, emphasis, emphases, text, whole } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"
import { noPadding, originBox, type TemplateNode } from "../../tree/index.js"

export const markerNumber = definePart({
  name: "marker-number",
  group: "annotation",
  tier: "simple",
  props: {
    name: text("Marker"),
    number: whole(1, 99),
    treatment: choice(["badge", "axis", "rank", "letter", "citation", "step"], "badge"),
    letter: choice(["", ..."ABCDEFabcdRL"], ""),
    size: choice(["regular", "large"], "regular"),
    on: choice(["page", "accent", "field"], "page"),
    emphasis,
  },
  variants: emphases,
  settings: {
    plain: {
      axis: { style: "caption", hug: true },
      letter: { style: "body2", size: "{part.marker-number.letter.size}" },
      citation: { style: "body2", lastWordsTogether: true },
      rank: { style: "body2", bold: true, fill: true, alignV: "top" },
    },
    sizes: { regular: "{part.marker-number.size}", large: "{part.marker-number.size.large}" },
    numbers: { regular: { style: "label" }, large: { style: "body2", bold: true } },
    radius: "{part.marker-number.radius}",
    fills: { default: "text", emphasised: "accent1", muted: "background2" },
    inks: {
      default: { var: "background" },
      emphasised: { var: "background" },
      muted: "{part.marker-number.ink.muted}",
    },
    step: {
      side: "{part.marker-number.step}",
      wide: "{part.marker-number.step.wide}",
      ring: "{part.marker-number.step.ring}",
      digits: "{part.marker-number.step.digits}",
    },
  },
  build: (
    { name, number, letter, size, on, emphasis, treatment },
    { sizes, numbers, radius, fills, inks, plain, step },
  ) => {
    if (treatment === "step") return stepMark(name, letter || String(number), on === "field", { ...step, radius })
    if (treatment !== "badge") {
      const mark = letter || String(number)
      const suffix = treatment === "letter" || treatment === "citation" ? "." : ""
      return textLayer(
        { name, text: mark + suffix, emphasis },
        {
          ...plain[treatment],
          ...(on === "accent" ? { color: { var: "background" } } : {}),
        },
      )
    }
    const side = sizes[size]
    const layer = textLayer(
      { name, text: letter || String(number), emphasis: "default", align: "center" },
      { ...numbers[size], color: inks[emphasis], figures: "tabular", alignV: "center" },
    )
    const { props } = layer
    const written = props?.text
    if (typeof written !== "object") throw new Error("marker-number: its number draws as text")
    return {
      ...layer,
      props: {
        ...props,
        box: originBox(side, side),
        sizing: { w: "fixed", h: "fixed" },
        radius,
        fills: [{ kind: "solid", color: { var: fills[emphasis] } }],
        text: { ...written, resize: "fixed", wrap: "none", padding: noPadding },
      },
    }
  },
})

function stepMark(
  name: string,
  mark: string,
  field: boolean,
  {
    side,
    wide,
    ring,
    digits,
    radius,
  }: { readonly [key in "side" | "wide" | "ring" | "digits" | "radius"]: `{${string}}` },
): TemplateNode {
  const layer = textLayer(
    { name, text: mark, emphasis: "default", align: "center" },
    { style: "label", bold: true, size: digits, color: { var: "background" }, figures: "tabular", alignV: "center" },
  )
  const written = layer.props?.text
  if (typeof written !== "object") throw new Error("marker-number: its number draws as text")
  const room = mark.length > 1 ? wide : side
  return {
    ...layer,
    props: {
      ...layer.props,
      box: originBox(room, room),
      sizing: { w: "fixed", h: "fixed" },
      radius,
      fills: [{ kind: "solid", color: { var: "accent1" } }],
      strokes: [{ kind: "solid", color: { var: field ? "background2" : "background" } }],
      stroke: { weight: ring, align: "outside", dash: "solid" },
      text: { ...written, resize: "fixed", wrap: "none", padding: noPadding },
    },
  }
}
