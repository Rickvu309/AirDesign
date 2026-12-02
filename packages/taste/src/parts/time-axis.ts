import { choice, emphasis, emphases, text } from "../block-props.js"
import { plotPart } from "../block-tree.js"
import { definePart } from "./define-part.js"

export const timeAxis = definePart({
  name: "time-axis",
  group: "container",
  tier: "simple",
  props: {
    name: text("Track"),
    mode: choice(["rail", "plot", "calendar", "inset-calendar", "schedule"], "rail"),
    emphasis,
  },
  variants: emphases,
  settings: {
    height: "{part.time-axis.height}",
    weight: "{part.time-axis.weight}",
    color: "text",
    faded: "{part.time-axis.faded}",
    calendarInset: "{part.time-axis.calendarInset}",
    scheduleGap: "{part.time-axis.scheduleGap}",
    scheduleBottom: "{part.time-axis.scheduleBottom}",
  },
  build: ({ name, mode }, { height, weight, color, faded, calendarInset, scheduleGap, scheduleBottom }, content) => {
    if (mode === "plot") return plotPart(name, content)
    return mode !== "rail"
      ? {
          type: "frame",
          name,
          props: {
            layout: {
              mode: "column",
              gap: mode === "schedule" ? scheduleGap : 0,
              padding: {
                t: 0,
                r: 0,
                b: mode === "schedule" ? scheduleBottom : 0,
                l: mode === "inset-calendar" ? calendarInset : 0,
              },
              align: "top-left",
            },
          },
          children: content,
        }
      : {
          type: "frame",
          name,
          props: {
            box: { x: 0, y: 0, w: 0, h: height, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fill", h: "fixed" },
            layout: { mode: "row", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-left" },
          },
          children: [
            ...content,
            {
              type: "shape",
              name: "Line",
              props: {
                geometry: { kind: "rect" },
                box: { x: 0, y: 0, w: 0, h: weight, rotation: 0, flipH: false, flipV: false },
                sizing: { w: "fill", h: "fixed" },
                fills: [{ kind: "solid", color: { var: color }, opacity: faded }],
              },
            },
          ],
        }
  },
})
