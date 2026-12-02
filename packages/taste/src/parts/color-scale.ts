import { choice, emphasis, emphases, keysOf, list, text, counts } from "../block-props.js"
import { rampFill, ramps, rampSteps } from "../ramps.js"
import type { LayoutFrame } from "../block-tree.js"
import { definePart, type Kit } from "./define-part.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const limits = counts({ bands: 6 })
const swatchOutline = "M0 0L1 0 1 1 0 1Z"

const origin = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const
type Alias = `{${string}}`

export const scaleKeyProps = {
  ramp: choice(ramps, "sequential"),
  ranges: list(
    text(""),
    [],
    limits.bands,
    "a list of the value range each step stands for from low to high, written in the steps when labels is steps",
  ),
  rangeKeys: list(text(""), [], limits.bands, "stable row identifiers for the ranges, in the same order"),
  coverage: choice(["complete", "missing"], "complete"),
  missingLabel: text("No data"),
}

export function scaleKey(
  {
    name,
    ramp,
    ranges,
    rangeKeys,
    coverage,
    missingLabel,
    keyed,
  }: {
    readonly name: string
    readonly ramp: typeof scaleKeyProps.ramp.default
    readonly ranges: readonly string[]
    readonly rangeKeys: readonly string[]
    readonly coverage: typeof scaleKeyProps.coverage.default
    readonly missingLabel: string
    readonly keyed: boolean
  },
  { height, keyWidth, near }: { readonly height: Alias; readonly keyWidth: Alias; readonly near: Alias },
  kit: Kit,
): LayoutFrame {
  const fills = rampSteps.map((step) => rampFill(ramp, step))
  const swatches =
    ranges.length === limits.bands && ramp === "diverging"
      ? [fills[0], "diverging lower", ...fills.slice(1)]
      : keyed && ranges.length > 0
        ? fills.slice(0, ranges.length)
        : fills
  const entries = [
    ...swatches.map((fill, at) => ({ fill, words: ranges[at] ?? "" })),
    ...(coverage === "missing" ? [{ fill: "missing", words: missingLabel }] : []),
  ]
  const keys = keysOf(
    entries.map(({ fill }, at) => (keyed && fill === "missing" ? "Missing" : (rangeKeys[at] ?? String(at + 1)))),
  )
  return {
    type: "frame",
    name,
    props: {
      sizing: { w: "hug", h: "hug" },
      layout: { mode: "column", gap: near, padding: flat, align: "top-left" },
    },
    children: entries.map(({ fill, words }, at) => {
      const swatch = kit.part(
        "region",
        { name: `${name} swatch ${keys[at]}`, outline: swatchOutline, fill, edge: "map" },
        keyed
          ? { sizing: { w: "fill", h: "fill" } }
          : { box: { ...origin, w: height, h: height }, sizing: { w: "fixed", h: "fixed" } },
      )
      const cell: LayoutFrame = {
        type: "frame",
        name: `${name} swatch cell ${keys[at]}`,
        props: {
          box: { ...origin, w: keyWidth, h: height },
          sizing: { w: "fixed", h: "fixed" },
          layout: { mode: "row", gap: 0, padding: flat, align: "center-left" },
        },
        children: [swatch],
      }
      return {
        type: "frame",
        name: `${name} row ${keys[at]}`,
        props: {
          sizing: { w: "hug", h: "hug" },
          layout: { mode: "row", gap: near, padding: flat, align: "center-left" },
        },
        children: [
          keyed ? cell : swatch,
          kit.part("label", {
            name: fill === "missing" ? `${name} coverage` : `${name} range ${keys[at]}`,
            text: words,
            size: "caption",
            fit: "hug",
          }),
        ],
      }
    }),
  }
}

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
