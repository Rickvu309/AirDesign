import { emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"

export const gitCommit = definePart({
  name: "git-commit",
  group: "container",
  tier: "simple",
  props: { name: text("Commit"), emphasis },
  variants: emphases,
  settings: {
    weight: "{part.git-commit.weight}",
    radius: "{part.git-commit.radius}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, emphasis }, { weight, radius, colors }, children) => ({
    type: "frame",
    name,
    props: {
      radius,
      fills: [{ kind: "solid", color: { var: "background" } }],
      strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
      stroke: { weight, align: "inside", dash: "solid" },
    },
    children,
  }),
})
