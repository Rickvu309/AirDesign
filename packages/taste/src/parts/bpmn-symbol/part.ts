import { choice, emphasis, emphases, text } from "../../tree/index.js"
import { eventOf, processKinds } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"

export const bpmnSymbol = definePart({
  name: "bpmn-symbol",
  group: "mark",
  tier: "simple",
  props: {
    name: text("BPMN symbol"),
    kind: choice([...processKinds, "message source"], "task"),
    text: text(""),
    density: choice(["regular", "compact"], "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    outlines: {
      diamond: "M0 .5L.5 0L1 .5L.5 1Z",
      intermediate: "M.5 0A.5 .5 0 1 0 .5 1A.5 .5 0 1 0 .5 0ZM.5 .115A.385 .385 0 1 0 .5 .885A.385 .385 0 1 0 .5 .115Z",
    },
    marks: {
      exclusive: "M.34 .34L.66 .66M.34 .66L.66 .34",
      parallel: "M.5 .27V.73M.27 .5H.73",
      clock: "M.5 .25A.25 .25 0 1 0 .5 .75A.25 .25 0 1 0 .5 .25ZM.5 .34V.5L.62 .56",
      envelope: "M.26 .35H.74V.65H.26ZM.26 .35L.5 .52L.74 .35",
      "sent envelope": "M.26 .35H.74V.65H.26Z",
      flap: "M.28 .37L.5 .52L.72 .37",
    },
    event: "{part.bpmn-symbol.event}",
    gateway: "{part.bpmn-symbol.gateway}",
    ring: "{part.bpmn-symbol.ring}",
    outer: "{part.bpmn-symbol.outer}",
    end: "{part.bpmn-symbol.end}",
    marker: "{part.bpmn-symbol.marker}",
    radius: "{part.bpmn-symbol.radius}",
    padding: "{part.bpmn-symbol.padding}",
    insetY: "{part.bpmn-symbol.insetY}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: (
    { name, kind, text, density, emphasis },
    { event, gateway, ring, outer, end, marker, radius, padding, insetY, colors, marks, outlines },
  ) => {
    const ink = { kind: "solid", color: { var: colors[emphasis] } } as const
    const page = { kind: "solid", color: { var: "background" } } as const
    const stroke = { weight: outer, align: "inside", dash: "solid" } as const
    if (kind === "task") {
      const label = textLayer(
        { name, text, emphasis: "default", align: "center" },
        {
          style: density === "compact" ? "caption" : "body2",
          alignV: "center",
          ...(emphasis === "emphasised" ? { bold: true } : {}),
        },
      )
      const words = label.props?.text
      if (typeof words !== "object") throw new Error("bpmn-symbol: a task draws as text")
      return {
        ...label,
        props: {
          ...label.props,
          radius,
          strokes: [{ kind: "solid", color: { var: colors.default } }],
          stroke,
          fills: [page],
          text: { ...words, padding: { t: insetY, r: padding, b: insetY, l: padding }, resize: "fixed" },
        },
      }
    }
    const source = kind === "message source"
    const stage = source ? undefined : eventOf(kind)
    const diamond = kind === "exclusive" || kind === "parallel"
    const size = source ? ring : diamond ? gateway : event
    const mark = diamond ? kind : stage?.mark
    const box = { x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false }
    const sizing = { w: "fixed", h: "fixed" } as const
    const decoration = (key: keyof typeof marks) => ({
      type: "shape" as const,
      name: `${name} ${key}`,
      props: {
        box,
        sizing,
        geometry: { kind: "path" as const, d: marks[key] },
        strokes: [key === "flap" ? page : ink],
        stroke: { ...stroke, weight: marker, align: "center" as const },
        ...(key === "sent envelope" ? { fills: [ink] } : {}),
      },
    })
    const outline = {
      type: "shape" as const,
      name: `${name} outline`,
      props: {
        box,
        sizing,
        geometry:
          diamond || stage?.stage === "intermediate"
            ? { kind: "path" as const, d: diamond ? outlines.diamond : outlines.intermediate }
            : { kind: "ellipse" as const },
        strokes: [ink],
        stroke: { ...stroke, weight: stage?.stage === "end" ? end : outer },
      },
    }
    return {
      type: "frame",
      name,
      props: { box, sizing, layout: { mode: "none" } },
      children:
        mark == null
          ? [outline]
          : mark === "sent envelope"
            ? [outline, decoration(mark), decoration("flap")]
            : [outline, decoration(mark)],
    }
  },
})
