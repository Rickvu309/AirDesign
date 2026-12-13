import { choice, emphasis, emphases, text } from "../../tree/index.js"
import { fixedFacts } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { directions, pathColor, landings, lineEnds, lineLayer } from "../line-layer.js"
import { originBox } from "../../tree/index.js"
import { routeLayer } from "../route-layer.js"

const ports = { thirds: fixedFacts.thirdsInWhole }

export const messageKinds = ["call", "signal", "reply"] as const

function axisCorner(halfStem: number) {
  const inner = String(1 / 2 - halfStem)
  const outer = String(1 / 2 + halfStem)
  return `M${inner} 0 L${outer} 0 L${outer} ${inner} L1 ${inner} L1 ${outer} L${inner} ${outer} Z`
}

export const arrow = definePart({
  name: "arrow",
  group: "connector",
  tier: "simple",
  props: {
    name: text("Arrow"),
    from: text(""),
    to: text(""),
    direction: choice(directions, "right"),
    emphasis,
    treatment: choice(["connector", "path", "axis-head", "axis-corner", "route"], "connector"),
    heads: choice(["none", "one", "both"], "one"),
    label: text(""),
    ends: choice(lineEnds, "touch"),
    route: choice(["elbow", "straight"], "elbow"),
    departure: choice(landings, "middle"),
    landing: choice(landings, "middle"),
    message: choice(["", ...messageKinds], ""),
    external: choice(["none", "start", "end"], "none"),
  },
  variants: emphases,
  settings: {
    axisHead: {
      size: "{part.arrow.axis-head.size}",
      color: { var: "text2" },
      stem: "{part.arrow.axis-corner.stem}",
      path: {
        up: "M0 1 L0.5 0 L1 1 Z",
        right: "M0 0 L1 0.5 L0 1 Z",
      },
    },
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    weights: {
      default: "{part.arrow.weight.default}",
      emphasised: "{part.arrow.weight.emphasised}",
      muted: "{part.arrow.weight.muted}",
    },
    head: "triangle",
    gap: "{part.arrow.gap}",
    protocolFont: "{font.mono}",
    stemWeight: "{part.arrow.weight.stem}",
    landing: { "first-third": 1 / ports.thirds, "last-third": 2 / ports.thirds },
    route: {
      colors: { default: "text2", emphasised: "accent1", muted: "text2" },
      weights: {
        default: "{part.arrow.route.weight}",
        emphasised: "{part.arrow.route.lit}",
        muted: "{part.arrow.route.weight}",
      },
      failed: "{part.arrow.route.failed}",
      radius: "{part.arrow.route.radius}",
      gap: "{part.arrow.gap}",
    },
  },
  build: (
    { message, external, route, heads, treatment, ...props },
    { axisHead, stemWeight, protocolFont, route: routeLook, ...look },
    _content,
    kit,
  ) => {
    if (treatment === "route")
      return routeLayer(
        { ...props, heads: heads === "both" ? "both" : "one", route },
        { ...routeLook, landing: look.landing },
      )
    if (treatment === "axis-corner" || treatment === "axis-head") {
      const { size, path, color, stem } = axisHead
      const d =
        treatment === "axis-corner"
          ? axisCorner(kit.number(stem) / kit.number(size) / 2)
          : props.direction === "up"
            ? path.up
            : path.right
      return {
        type: "shape",
        name: props.name,
        props: {
          geometry: { kind: "path", d },
          box: originBox(size, size),
          sizing: { w: "fixed", h: "fixed" },
          fills: [{ kind: "solid", color }],
        },
      }
    }
    const line = lineLayer(
      { ...props, heads: heads === "both" ? "both" : "one" },
      {
        ...look,
        ...(treatment === "path"
          ? {
              colors: { ...look.colors, emphasised: pathColor },
              weights: { ...look.weights, emphasised: look.weights.default },
            }
          : {}),
        route,
        ...(heads === "none" ? { weights: { ...look.weights, default: stemWeight } } : {}),
        ...(message === "" ? {} : { route: "straight", dash: message === "reply" ? "dash" : "solid" }),
        head:
          external === "end"
            ? "circle"
            : message === "signal" || message === "reply"
              ? "arrow"
              : heads === "none"
                ? "none"
                : look.head,
        ...(external === "start" ? { tail: "circle" } : {}),
      },
    )
    const text = line.props?.text
    if (typeof text !== "object") return line
    const active = props.emphasis === "emphasised"
    const path = treatment === "path"
    if (!active && !path) return line
    const split = text.chars.indexOf("\n")
    const spans =
      path && text.spans.length === 0
        ? [
            { end: split > 0 ? split : text.chars.length, bold: active },
            ...(split > 0 ? [{ end: text.chars.length, font: protocolFont, color: { var: look.colors.muted } }] : []),
          ]
        : path
          ? text.spans
          : text.spans.map((span) => ({ ...span, color: { var: look.colors.emphasised } }))
    return {
      ...line,
      props: {
        ...line.props,
        text: { ...text, spans },
      },
    }
  },
})
