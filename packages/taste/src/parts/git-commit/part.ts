import { choice, emphasis, emphases, text } from "../../tree/index.js"
import { definePart } from "../define-part.js"

export const gitCommit = definePart({
  name: "git-commit",
  group: "mark",
  tier: "simple",
  props: { name: text("Commit"), emphasis, mark: choice(["commit", "flag up", "flag down"], "commit") },
  variants: emphases,
  settings: {
    weight: "{part.git-commit.weight}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
    fills: { default: "background", emphasised: "accent1", muted: "background" },
    flags: { "flag up": "M.5 1L.5 0L1 .25L.5 .5", "flag down": "M.5 0L.5 1L1 .75L.5 .5" },
  },
  build: ({ name, emphasis, mark }, { weight, colors, fills, flags }) =>
    mark === "commit"
      ? {
          type: "shape",
          name,
          props: {
            sizing: { w: "fixed", h: "fixed" },
            geometry: { kind: "ellipse" },
            fills: [{ kind: "solid", color: { var: fills[emphasis] } }],
            strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
            stroke: { weight, align: "inside", dash: "solid" },
          },
        }
      : {
          type: "shape",
          name,
          props: {
            sizing: { w: "fixed", h: "fixed" },
            geometry: { kind: "path", d: flags[mark] },
            fills: [{ kind: "solid", color: { var: colors[emphasis] } }],
            strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
            stroke: { weight, align: "center", dash: "solid" },
          },
        },
})
