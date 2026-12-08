import { choice, emphasis, emphases, text } from "../../tree/index.js"
import { rampFill, rampSteps } from "../../tree/index.js"
import { type LayoutFrame, columnFrame, gridFrame, rowFrame } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { scaleKeyProps, scaleKey } from "../scale-key.js"

export const colorScale = definePart({
  name: "color-scale",
  group: "scale",
  tier: "compound",
  props: {
    name: text("Scale"),
    ...scaleKeyProps,
    low: text("Low", "the words under the first step"),
    middle: text("", "the words under the middle step, such as the midpoint of a diverging ramp, or empty for none"),
    high: text("High", "the words under the last step"),
    labels: choice(["ends", "steps"], "ends"),
    direction: choice(["across", "down", "key"], "across"),
    emphasis,
  },
  variants: emphases,
  settings: {
    steps: {
      x: 0,
      y: 0,
      w: "{part.color-scale.width}",
      h: "{part.color-scale.height}",
      rotation: 0,
      flipH: false,
      flipV: false,
    },
    keyWidth: "{part.color-scale.width.key}",
    labelled: { w: "{part.color-scale.width.labelled}", h: "{part.color-scale.height.labelled}" },
    gap: "{part.color-scale.gap}",
    near: "{part.color-scale.near}",
  },
  build: (
    { name, ramp, low, middle, high, labels, ranges, direction, rangeKeys, coverage, missingLabel, emphasis },
    { steps, keyWidth, labelled, gap, near },
    kit,
  ) => {
    if (direction !== "across") {
      const keyed = direction === "key"
      return scaleKey(
        { name, ramp, ranges, rangeKeys, coverage, missingLabel, keyed },
        { height: steps.h, keyWidth, near },
        kit,
      )
    }

    const hasMiddle = middle.trim() !== ""
    const ends = [
      { at: "low", words: low, align: "left" },
      ...(hasMiddle ? [{ at: "middle", words: middle, align: "center" }] : []),
      { at: "high", words: high, align: "right" },
    ] as const
    const words = gridFrame(
      `${name} ends`,
      {
        box: { ...steps, h: 0 },
        sizing: { w: "fill", h: "hug" },
        columns: ends.map(({ at }) => (at === "middle" ? "hug" : { fr: 1 })),
        rows: ["hug"],
        gap: near,
      },
      ends.map(({ at, words: said, align }) =>
        kit.part("label", {
          name: `${name} ${at}`,
          text: said,
          size: "caption",
          align,
          emphasis: emphasis === "muted" ? "muted" : "default",
          weight: emphasis === "emphasised" && (at === "middle" || !hasMiddle) ? "bold" : "regular",
        }),
      ),
    ) satisfies LayoutFrame
    const labelsInSteps = labels === "steps"
    const stepEmphasis = !labelsInSteps && emphasis === "emphasised" ? "default" : emphasis
    const placement = labelsInSteps
      ? { sizing: { w: "hug", h: "hug" } as const, gap: near }
      : { box: { ...steps, h: 0 }, sizing: { w: "fixed", h: "hug" } as const, gap: near }
    return columnFrame(name, placement, [
      rowFrame(
        `${name} steps`,
        {
          box: labelsInSteps ? { ...steps, ...labelled } : steps,
          sizing: { w: labelsInSteps ? "fixed" : "fill", h: "fixed" },
          gap,
          align: "center-left",
        },
        rampSteps.map((n) =>
          kit.part("heat-cell", {
            name: `${name} step ${String(n)}`,
            value: labelsInSteps ? (ranges[n - 1] ?? "") : "",
            fill: rampFill(ramp, n),
            emphasis: stepEmphasis,
          }),
        ),
      ),
      ...(labelsInSteps ? [] : [words]),
    ])
  },
})
