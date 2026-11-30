import { choice, emphasis, emphases, text } from "../block-props.js"
import { fillSettings, isStrong, rampFills } from "../ramps.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const heatCell = definePart({
  name: "heat-cell",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Cell"),
    value: text("", "the value printed in the cell, or empty for none"),
    fill: choice([...rampFills, "missing"], "sequential 3"),
    emphasis,
  },
  variants: emphases,
  settings: {
    fills: fillSettings("heat-cell"),
    faded: "{part.heat-cell.faded}",
    onStrong: { var: "background" },
    focus: { color: { var: "text" }, weight: "{part.heat-cell.focus}" },
    missing: {
      text: "—",
      fill: { var: "background" },
      color: "{part.heat-cell.edge}",
      weight: "{part.heat-cell.edge.weight}",
    },
  },
  build: ({ name, value, fill, emphasis }, { fills, faded, onStrong, focus, missing }) => {
    const muted = emphasis === "muted"
    const onRamp = fill !== "missing"
    const edge = emphasis === "emphasised" ? focus : onRamp ? undefined : missing
    const paint = {
      fills: [
        fill === "missing"
          ? { kind: "solid" as const, color: missing.fill }
          : { kind: "solid" as const, color: fills[fill], ...(muted ? { opacity: faded } : {}) },
      ],
      ...(edge === undefined
        ? {}
        : {
            strokes: [{ kind: "solid" as const, color: edge.color }],
            stroke: { weight: edge.weight, align: "inside" as const, dash: "solid" as const },
          }),
    }
    const written = onRamp || value.trim() !== "" ? value : missing.text
    if (written === "")
      return { type: "shape", name, props: { geometry: { kind: "rect" }, sizing: { w: "fill", h: "fill" }, ...paint } }
    const strong = fill !== "missing" && !muted && isStrong(fill)
    const words = textLayer(
      { name, text: written, emphasis: onRamp ? "default" : "muted", align: "center" },
      { style: "caption", alignV: "center", fill: true, figures: "tabular", ...(strong ? { color: onStrong } : {}) },
    )
    const said = words.props?.text
    return {
      ...words,
      props: { ...words.props, ...paint, ...(typeof said === "object" ? { text: { ...said, resize: "fixed" } } : {}) },
    }
  },
})
