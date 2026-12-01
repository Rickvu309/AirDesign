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
    fill: choice([...rampFills, "missing", "empty"], "sequential 3"),
    missing: choice(["dash", "blank"], "dash"),
    size: choice(["regular", "large"], "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    fills: fillSettings("heat-cell"),
    styles: { regular: "caption", large: "body" },
    faded: "{part.heat-cell.faded}",
    onStrong: { var: "background" },
    focus: { color: { var: "text" }, weight: "{part.heat-cell.focus}" },
    missing: {
      text: "—",
      fill: { var: "background" },
      color: "{part.heat-cell.edge}",
      weight: "{part.heat-cell.edge.weight}",
    },
    empty: { fill: { var: "background" }, color: "{part.heat-cell.empty}", weight: "{part.heat-cell.empty.weight}" },
  },
  build: (
    { name, value, fill, missing: marked, size, emphasis },
    { fills, styles, faded, onStrong, focus, missing, empty },
  ) => {
    const muted = emphasis === "muted"
    const ramp = fill === "missing" || fill === "empty" ? undefined : fill
    const offRamp = fill === "missing" ? missing : empty
    const edge = emphasis === "emphasised" ? focus : ramp === undefined ? offRamp : undefined
    const paint = {
      fills: [
        ramp === undefined
          ? { kind: "solid" as const, color: offRamp.fill }
          : { kind: "solid" as const, color: fills[ramp], ...(muted ? { opacity: faded } : {}) },
      ],
      ...(edge === undefined
        ? {}
        : {
            strokes: [{ kind: "solid" as const, color: edge.color }],
            stroke: { weight: edge.weight, align: "inside" as const, dash: "solid" as const },
          }),
    }
    const written = fill === "missing" && value.trim() === "" && marked === "dash" ? missing.text : value
    if (written === "")
      return { type: "shape", name, props: { geometry: { kind: "rect" }, sizing: { w: "fill", h: "fill" }, ...paint } }
    const strong = ramp !== undefined && !muted && isStrong(ramp)
    const words = textLayer(
      { name, text: written, emphasis: ramp === undefined ? "muted" : "default", align: "center" },
      { style: styles[size], alignV: "center", fill: true, figures: "tabular", ...(strong ? { color: onStrong } : {}) },
    )
    const said = words.props?.text
    return {
      ...words,
      props: { ...words.props, ...paint, ...(typeof said === "object" ? { text: { ...said, resize: "fixed" } } : {}) },
    }
  },
})
