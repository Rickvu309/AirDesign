import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"

const sites = choice(["t", "r", "b", "l", "c"], "c")
const layerNamed = (name: string) => name as never

export const leaderLine = definePart({
  name: "leader-line",
  group: "connector",
  tier: "simple",
  props: {
    name: text("Leader"),
    from: text(""),
    to: text(""),
    fromSite: sites,
    toSite: sites,
    start: choice(["none", "dot"], "none"),
    emphasis,
  },
  variants: emphases,
  settings: {
    weight: "{part.leader-line.weight}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, from, to, fromSite, toSite, start, emphasis }, { weight, colors }) => ({
    type: "shape",
    name,
    props: {
      strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
      stroke: { weight, align: "center", dash: "solid" },
      geometry: {
        kind: "line",
        start: { node: layerNamed(from), site: fromSite },
        end: { node: layerNamed(to), site: toSite },
        route: "straight",
        arrows: [start === "dot" ? "circle" : "none", "none"],
      },
    },
  }),
})
