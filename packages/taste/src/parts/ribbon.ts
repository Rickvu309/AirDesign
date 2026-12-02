import { BlockPropertyError, choice, emphasis, emphases, fraction, portion, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const flowTones = ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6"] as const

const middle = 1 / 2

export const ribbon = definePart({
  name: "ribbon",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Ribbon"),
    from: fraction(0),
    to: fraction(middle),
    share: portion(0.25, "the flow thickness as a fraction of the part's height"),
    tone: choice(flowTones, "accent1"),
    emphasis,
  },
  variants: emphases,
  settings: {
    opacities: {
      default: "{part.ribbon.opacity.default}",
      emphasised: "{part.ribbon.opacity.emphasised}",
      muted: "{part.ribbon.opacity.muted}",
    },
  },
  build: ({ name, from, to, share, tone, emphasis }, { opacities }) => {
    const fromBottom = from + share
    const toBottom = to + share
    if (fromBottom > 1)
      throw new BlockPropertyError("from", "ribbon: the source band must end within the part's height")
    if (toBottom > 1)
      throw new BlockPropertyError("to", "ribbon: the destination band must end within the part's height")
    const d = [
      `M0 ${from}`,
      `C${middle} ${from} ${middle} ${to} 1 ${to}`,
      `L1 ${toBottom}`,
      `C${middle} ${toBottom} ${middle} ${fromBottom} 0 ${fromBottom}`,
      "Z",
    ].join(" ")
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "path", d },
        sizing: { w: "fill", h: "fill" },
        fills: [{ kind: "solid", color: { var: tone }, opacity: opacities[emphasis] }],
      },
    }
  },
})
