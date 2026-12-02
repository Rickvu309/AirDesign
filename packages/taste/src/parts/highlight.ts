import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { solidPoint } from "./point.js"
import { textLayer } from "./text-layer.js"

export const highlight = definePart({
  name: "highlight",
  group: "annotation",
  tier: "simple",
  holds: true,
  props: {
    name: text("Highlight"),
    treatment: choice(["area", "point"], "area"),
    look: choice(["fill", "ring", "signal", "critical-task", "finding", "code-line"], "fill"),
    round: choice(["all", "top", "bottom", "none"], "all"),
    task: text(""),
    taskId: text(""),
    duration: text(""),
    text: text(""),
    size: choice(["regular", "small"], "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    signalSize: "{part.highlight.signalSize}",
    point: {
      size: "{part.highlight.point.size}",
      paint: { color: { var: "accent1" } },
      edge: { weight: "{part.highlight.point.edge}", color: "background" },
    },
    fill: "background2",
    ring: "accent1",
    weight: "{part.highlight.weight}",
    radius: "{part.highlight.radius}",
    finding: { regular: "body2", small: "caption" },
    nodeTint: "{part.highlight.nodeTint}",
    nodeWeight: "{part.highlight.nodeWeight}",
    codeLine: "accent1",
  },
  build: (
    { name, look, round, task, taskId, duration, text, size, treatment },
    { fill, ring, weight, radius, signalSize, nodeTint, nodeWeight, finding, point, codeLine },
    children,
    kit,
  ) => {
    if (treatment === "point") return solidPoint(name, point)
    if (look === "code-line")
      return { type: "frame", name, props: { fills: [{ kind: "solid", color: { var: codeLine } }] }, children }
    if (look === "signal")
      return kit.part(
        "point",
        { name, tone: "negative" },
        { box: { x: 0, y: 0, w: signalSize, h: signalSize, rotation: 0, flipH: false, flipV: false } },
      )
    if (look === "critical-task") {
      const node = kit.part("node", {
        name,
        text: task,
        context: taskId,
        does: duration,
        detail: "duration",
        size: "detail",
        inset: "compact",
      })
      return {
        ...node,
        props: {
          ...node.props,
          fills: [{ kind: "solid", color: { var: ring }, opacity: nodeTint }],
          strokes: [{ kind: "solid", color: { var: ring } }],
          stroke: { weight: nodeWeight, align: "inside", dash: "solid" },
        },
      }
    }
    if (look === "finding")
      return textLayer(
        { name, text, emphasis: "default" },
        { style: finding[size], bold: true, lastWordsTogether: true },
      )
    const top = round === "all" || round === "top" ? radius : 0
    const bottom = round === "all" || round === "bottom" ? radius : 0
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        sizing: { w: "fill", h: "fill" },
        radius: [top, top, bottom, bottom],
        fills: look === "fill" ? [{ kind: "solid", color: { var: fill } }] : [],
        strokes: look === "ring" ? [{ kind: "solid", color: { var: ring } }] : [],
        stroke: { weight, align: "inside", dash: "solid" },
      },
    }
  },
})
