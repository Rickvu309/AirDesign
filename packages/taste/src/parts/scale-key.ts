import { choice, keysOf, list, text, counts } from "../tree/index.js"
import { rampFill, ramps, rampSteps } from "../tree/index.js"
import { type LayoutFrame, columnFrame, rowFrame } from "../tree/index.js"
import { type Kit } from "./define-part.js"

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
    edge = "map",
  }: {
    readonly name: string
    readonly ramp: typeof scaleKeyProps.ramp.default
    readonly ranges: readonly string[]
    readonly rangeKeys: readonly string[]
    readonly coverage: typeof scaleKeyProps.coverage.default
    readonly missingLabel: string
    readonly keyed: boolean
    readonly edge?: "map" | "phase-map"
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
  return columnFrame(
    name,
    { sizing: { w: "hug", h: "hug" }, gap: near },
    entries.map(({ fill, words }, at) => {
      const swatch = kit.part(
        "region",
        { name: `${name} swatch ${keys[at]}`, outline: swatchOutline, fill, edge },
        keyed
          ? { sizing: { w: "fill", h: "fill" } }
          : { box: { ...origin, w: height, h: height }, sizing: { w: "fixed", h: "fixed" } },
      )
      const cell: LayoutFrame = rowFrame(
        `${name} swatch cell ${keys[at]}`,
        { box: { ...origin, w: keyWidth, h: height }, sizing: { w: "fixed", h: "fixed" }, align: "center-left" },
        [swatch],
      )
      return rowFrame(`${name} row ${keys[at]}`, { sizing: { w: "hug", h: "hug" }, gap: near, align: "center-left" }, [
        keyed ? cell : swatch,
        kit.part("label", {
          name: fill === "missing" ? `${name} coverage` : `${name} range ${keys[at]}`,
          text: words,
          size: "caption",
          fit: "hug",
        }),
      ])
    }),
  )
}
