import { choice, emphasis, emphases, text } from "../../tree/index.js"
import { fillSettings, isStrong, rampFills } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"
import { noPadding } from "../../tree/index.js"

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
    marker: choice(["none", "low", "high"], "none"),
    emphasis,
  },
  variants: emphases,
  settings: {
    markerPath: "M0.5 0L1 0.52H0.67V1H0.33V0.52H0Z",
    fills: fillSettings("heat-cell"),
    styles: { regular: "caption", large: "body" },
    markerSize: "{part.heat-cell.marker.size}",
    faded: "{part.heat-cell.faded}",
    onStrong: { var: "background" },
    ink: { var: "text" },
    focus: { color: { var: "text" }, weight: "{part.heat-cell.focus}" },
    missing: {
      text: "n/a",
      fill: { var: "background" },
      color: "{part.heat-cell.edge}",
      weight: "{part.heat-cell.edge.weight}",
    },
    empty: { fill: { var: "background" }, color: "{part.heat-cell.empty}", weight: "{part.heat-cell.empty.weight}" },
  },
  build: (
    { name, value, fill, missing: marked, size, marker, emphasis },
    { markerPath, fills, styles, faded, onStrong, ink, markerSize, focus, missing, empty },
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
    const strong = ramp !== undefined && !muted && isStrong(ramp)
    if (written === "" && marker !== "none")
      return {
        type: "frame",
        name,
        props: {
          ...paint,
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "row", align: "center-center", gap: 0, padding: noPadding },
        },
        children: [
          {
            type: "shape",
            name: marker === "low" ? "Low arrow" : "High arrow",
            props: {
              box: { x: 0, y: 0, w: markerSize, h: markerSize, rotation: 0, flipH: false, flipV: marker === "low" },
              geometry: { kind: "path", d: markerPath },
              sizing: { w: "fixed", h: "fixed" },
              fills: [{ kind: "solid", color: strong ? onStrong : ink }],
            },
          },
        ],
      }
    if (written === "")
      return { type: "shape", name, props: { geometry: { kind: "rect" }, sizing: { w: "fill", h: "fill" }, ...paint } }
    const words = textLayer(
      { name, text: written, emphasis: ramp === undefined ? "muted" : "default", align: "center" },
      {
        style: styles[size],
        alignV: "center",
        fill: true,
        figures: "tabular",
        bold: emphasis === "emphasised",
        ...(strong ? { color: onStrong } : {}),
      },
    )
    const said = words.props?.text
    return {
      ...words,
      props: { ...words.props, ...paint, ...(typeof said === "object" ? { text: { ...said, resize: "fixed" } } : {}) },
    }
  },
})
