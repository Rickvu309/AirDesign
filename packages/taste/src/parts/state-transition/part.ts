import { choice, emphasis, emphases, fraction, reference, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { lineLayer } from "../line-layer.js"

export const stateSides = ["t", "r", "b", "l"] as const
export type StateSide = (typeof stateSides)[number]

export const stateTransition = definePart({
  name: "state-transition",
  group: "connector",
  tier: "simple",
  props: {
    name: text("State transition"),
    from: text(""),
    to: text(""),
    fromSite: choice(stateSides, "r"),
    toSite: choice(stateSides, "l"),
    departure: fraction(0.5),
    landing: fraction(0.5),
    axis: choice(["x", "y"], "x"),
    lane: reference(null),
    turn: reference(null),
    emphasis,
  },
  variants: emphases,
  settings: {
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    weights: {
      default: "{part.state-transition.weight}",
      emphasised: "{part.state-transition.weight}",
      muted: "{part.state-transition.weight}",
    },
    head: "arrow",
  },
  build: ({ departure, landing, axis, lane, turn, ...props }, settings) => {
    const line = lineLayer(
      { ...props, direction: "right" },
      { ...settings, route: lane === null ? "straight" : "elbow" },
    )
    const geometry = line.props?.geometry
    if (typeof geometry !== "object" || geometry.kind !== "line" || !("start" in geometry)) return line
    return {
      ...line,
      props: {
        ...line.props,
        geometry: {
          ...geometry,
          start: { ...geometry.start, along: departure },
          end: { ...geometry.end, along: landing },
          ...(lane === null
            ? {}
            : {
                channels: [
                  { axis, at: lane },
                  ...(turn === null ? [] : ([{ axis: axis === "x" ? "y" : "x", at: turn }] as const)),
                ],
              }),
        },
      },
    }
  },
})
