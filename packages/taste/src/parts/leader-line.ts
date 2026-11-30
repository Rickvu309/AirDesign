import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./definition.js"

const sites = choice(["t", "r", "b", "l", "c"], "c")
const layerNamed = (name: string) => name as never

export const leaderLine = definePart({
  name: "leader-line",
  group: "connector",
  tier: "simple",
  props: { name: text("Leader"), from: text(""), to: text(""), fromSite: sites, toSite: sites, emphasis },
  variants: emphases,
  settings: { weight: "{part.leader-line.weight}", color: "text2" },
  build: ({ name, from, to, fromSite, toSite }, { weight, color }) => ({
    type: "shape",
    name,
    props: {
      strokes: [{ kind: "solid", color: { var: color } }],
      stroke: { weight, align: "center", dash: "solid" },
      geometry: {
        kind: "line",
        start: { node: layerNamed(from), site: fromSite },
        end: { node: layerNamed(to), site: toSite },
        route: "straight",
        arrows: ["none", "none"],
      },
    },
  }),
})
