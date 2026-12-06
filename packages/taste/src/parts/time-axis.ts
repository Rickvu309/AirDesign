import { choice, emphasis, emphases, text } from "../block-props.js"
import { plotPart, columnFrame, originBox, rowFrame } from "../block-tree.js"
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
  build: (
    { name, mode, emphasis },
    { height, weight, color, faded, calendarInset, scheduleGap, scheduleBottom },
    content,
  ) => {
    if (mode === "plot") return plotPart(name, content)
    const railColor =
      emphasis === "emphasised" ? ("accent1" as const) : emphasis === "muted" ? ("text2" as const) : color
    const railOpacity = emphasis === "emphasised" || emphasis === "muted" ? undefined : faded
    return mode !== "rail"
      ? columnFrame(
          name,
          {
            gap: mode === "schedule" ? scheduleGap : 0,
            padding: {
              t: 0,
              r: 0,
              b: mode === "schedule" ? scheduleBottom : 0,
              l: mode === "inset-calendar" ? calendarInset : 0,
            },
          },
          content,
        )
      : rowFrame(name, { box: originBox(0, height), sizing: { w: "fill", h: "fixed" }, align: "center-left" }, [
          ...content,
          {
            type: "shape",
            name: "Line",
            props: {
              geometry: { kind: "rect" },
              box: originBox(0, weight),
              sizing: { w: "fill", h: "fixed" },
              fills: [
                {
                  kind: "solid",
                  color: { var: railColor },
                  ...(railOpacity === undefined ? {} : { opacity: railOpacity }),
                },
              ],
            },
          },
        ])
  },
})
