import { blockRules, choice, emphasis, emphases, list, text } from "../block-props.js"
import { rampFill, ramps, rampSteps } from "../ramps.js"
import type { LayoutFrame } from "../block-tree.js"
import { definePart } from "./define-part.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const limits = blockRules({ bands: 6 })
const swatchOutline = "M0 0L1 0 1 1 0 1Z"

export const colorScale = definePart({
  name: "color-scale",
  group: "scale",
  tier: "compound",
  props: {
    name: text("Scale"),
    ramp: choice(ramps, "sequential"),
    low: text("Low", "the words under the first step"),
    middle: text("", "the words under the middle step, such as the midpoint of a diverging ramp, or empty for none"),
    high: text("High", "the words under the last step"),
    labels: choice(["ends", "steps"], "ends"),
    ranges: list(
      text(""),
      [],
      limits.bands,
      "a list of the value range each step stands for from low to high, written in the steps when labels is steps",
    ),
    direction: choice(["across", "down"], "across"),
    coverage: choice(["complete", "missing"], "complete"),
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
    labelled: { w: "{part.color-scale.width.labelled}", h: "{part.color-scale.height.labelled}" },
    gap: "{part.color-scale.gap}",
    near: "{part.color-scale.near}",
  },
  build: (
    { name, ramp, low, middle, high, labels, ranges, direction, coverage, emphasis },
    { steps, labelled, gap, near },
    kit,
  ) => {
    if (direction === "down") {
      const fills = rampSteps.map((step) => rampFill(ramp, step))
      const bands =
        ranges.length === limits.bands && ramp === "diverging"
          ? [fills[0], "diverging lower", ...fills.slice(1)]
          : fills
      const entries = [
        ...bands.map((fill, at) => ({ fill, words: ranges[at] ?? "" })),
        ...(coverage === "missing" ? [{ fill: "missing", words: "No data" }] : []),
      ]
      return {
        type: "frame",
        name,
        props: {
          sizing: { w: "hug", h: "hug" },
          layout: { mode: "column", gap: near, padding: flat, align: "top-left" },
        },
        children: entries.map(({ fill, words }, at) => ({
          type: "frame",
          name: `${name} row ${String(at + 1)}`,
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: { mode: "row", gap: near, padding: flat, align: "center-left" },
          },
          children: [
            kit.part(
              "region",
              { name: `${name} swatch ${String(at + 1)}`, outline: swatchOutline, fill, edge: "map" },
              {
                box: { ...steps, w: steps.h },
                sizing: { w: "fixed", h: "fixed" },
              },
            ),
            kit.part("label", {
              name: fill === "missing" ? `${name} coverage` : `${name} range ${String(at + 1)}`,
              text: words,
              size: "caption",
              fit: "hug",
            }),
          ],
        })),
      }
    }

    const ends = [
      { at: "low", words: low, align: "left" },
      ...(middle.trim() === "" ? [] : [{ at: "middle", words: middle, align: "center" }]),
      { at: "high", words: high, align: "right" },
    ] as const
    const words = {
      type: "frame",
      name: `${name} ends`,
      props: {
        box: { ...steps, h: 0 },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "grid",
          columns: ends.map(({ at }) => (at === "middle" ? "hug" : { fr: 1 })),
          rows: ["hug"],
          gap: 0,
          padding: flat,
        },
      },
      children: ends.map(({ at, words: said, align }) =>
        kit.part("label", {
          name: `${name} ${at}`,
          text: said,
          size: "caption",
          align,
          emphasis: emphasis === "muted" ? "muted" : "default",
        }),
      ),
    } satisfies LayoutFrame
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "hug", h: "hug" },
        layout: { mode: "column", gap: near, padding: flat, align: "top-left" },
      },
      children: [
        {
          type: "frame",
          name: `${name} steps`,
          props: {
            box: labels === "steps" ? { ...steps, ...labelled } : steps,
            sizing: { w: "fixed", h: "fixed" },
            layout: { mode: "row", gap, padding: flat, align: "center-left" },
          },
          children: rampSteps.map((n) =>
            kit.part("heat-cell", {
              name: `${name} step ${String(n)}`,
              value: labels === "steps" ? (ranges[n - 1] ?? "") : "",
              fill: rampFill(ramp, n),
              emphasis,
            }),
          ),
        },
        ...(labels === "ends" ? [words] : []),
      ],
    }
  },
})
