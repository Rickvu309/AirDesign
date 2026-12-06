import { BlockPropertyError, filled, list, names, reference, text, counts } from "../block-props.js"
import { type Child, type LayoutFrame, rowFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { rampFill, rampSteps } from "../ramps.js"
import { titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { heatReading } from "./heat-reading.js"
import { heatScale } from "./heat-scale.js"
import { none, ruledGrid, stacked, type RuledRow } from "./table.js"

const rules = counts({ fewest: 2, regular: 3, most: 5, maxCount: 9_999_999 })
const advice = "Use a table of the most common errors or show a smaller matrix and name the subset."
const integer = new Intl.NumberFormat("en-US")
const stub = "{sizing.confusionMatrix.stub.w}"
const headPadding = { ...none, t: "{space.075}", b: "{space.075}" } as const
const origin = { x: 0, y: 0, rotation: 0, flipH: false, flipV: false } as const

function slot(name: string, row: number, col: number, w: `{${string}}`, child: Child, h?: `{${string}}`): LayoutFrame {
  return {
    type: "frame",
    name,
    props: {
      box: { ...origin, w, h: h ?? 0 },
      sizing: { w: "fixed", h: h === undefined ? "fill" : "fixed" },
      cell: { row, col },
      layout: {
        ...stacked,
        align: h === undefined ? (col === 0 ? "bottom-left" : "bottom-center") : "center-left",
        padding: { ...(h === undefined ? headPadding : none), l: col === 0 ? "{space.050}" : 0 },
      },
    },
    children: [child],
  }
}

const axis = (kit: Kit, name: string, text: string, align: "left" | "center" = "left") =>
  kit.part("label", { name, text, size: "caption", align })

export const confusionMatrix = defineBlock({
  name: "confusion-matrix",
  need: "prove",
  purpose: "Show which classes a classifier gets right and which it confuses.",
  guidance:
    "Name the dataset and evaluation split in the subtitle. Each class appears in the same order down the rows (actual) and across the columns (predicted). Give a whole count for every intersection, including zero. Use null for an unreported count. Keep class names short and distinct.",
  layout: "grid",
  minimum: ({ classes }) =>
    classes.length > rules.regular
      ? {
          w: "{sizing.confusionMatrix.w}",
          h:
            classes.length === rules.most
              ? "{sizing.confusionMatrix.minimum.fiveClasses.h}"
              : "{sizing.confusionMatrix.minimum.fourClasses.h}",
        }
      : { w: "{sizing.confusionMatrix.minimum.w}", h: "{sizing.confusionMatrix.minimum.h}" },
  props: {
    title: text("Shipping misread as returns is the top error", titleMeaning),
    subtitle: filled("US support test set · 2,400 held-out tickets, 2025", "the dataset, evaluation split and period"),
    classes: names(
      ["Billing", "Returns", "Shipping"],
      { min: rules.fewest, max: rules.most },
      `short, distinct class names. ${advice}`,
    ),
    counts: list(
      list(reference(null, "a nonnegative whole count, or null for unreported"), [], rules.most),
      [
        [780, 20, 0],
        [12, 720, 68],
        [9, 141, 650],
      ],
      rules.most,
      `one row of counts per actual class, in class order. ${advice}`,
    ),
  },
  variants: [],
  advice,
  build: ({ title, subtitle, classes, counts }, kit) => {
    if (classes.length !== counts.length || counts.some((row) => row.length !== classes.length))
      throw new BlockPropertyError("counts", `Give one count per predicted class in each actual class row. ${advice}`)
    const observed = counts.flat().filter((count) => count !== null)
    if (observed.some((count) => !Number.isInteger(count) || count < 0 || count > rules.maxCount))
      throw new BlockPropertyError(
        "counts",
        `Use nonnegative whole counts up to ${integer.format(rules.maxCount)}, or null for unreported. ${advice}`,
      )
    const size: `{${string}}` =
      classes.length > rules.regular ? "{sizing.confusionMatrix.compact}" : "{sizing.confusionMatrix.cell}"
    const maxCount = Math.max(0, ...observed)
    const topError = Math.max(
      0,
      ...counts.flatMap((row, actual) => row.map((count, predicted) => (actual === predicted ? 0 : (count ?? 0)))),
    )
    const scale = heatScale([0, maxCount], null, 0)
    const rows: readonly RuledRow[] = [
      {
        key: "Predicted class",
        kind: "head",
        ruleFrom: 1,
        cells: (row) => [
          {
            type: "frame",
            name: "Predicted axis heading",
            props: {
              cell: { row, col: 1, colSpan: classes.length },
              sizing: { w: "fill", h: "hug" },
              layout: { ...stacked, padding: headPadding },
            },
            children: [axis(kit, "Predicted axis", "**Predicted class**", "center")],
          },
        ],
      },
      {
        key: "Actual class",
        kind: "head",
        cells: (row) => [
          slot("Actual axis slot", row, 0, stub, axis(kit, "Actual axis", "**Actual class**")),
          ...classes.map((label, at) =>
            slot(`Predicted slot: ${label}`, row, at + 1, size, axis(kit, `Predicted: ${label}`, label, "center")),
          ),
        ],
      },
      ...classes.map((label, at): RuledRow => ({
        key: label,
        kind: "body",
        cells: (row) => [
          slot(`Actual slot: ${label}`, row, 0, stub, axis(kit, `Actual: ${label}`, label), size),
          ...counts[at]!.map((count, col): LayoutFrame => ({
            type: "frame",
            name: `Tile: ${JSON.stringify([label, classes[col]])}`,
            props: {
              box: { ...origin, w: size, h: size },
              sizing: { w: "fixed", h: "fixed" },
              cell: { row, col: col + 1 },
              layout: {
                ...stacked,
                padding: { t: "{space.025}", r: "{space.025}", b: "{space.025}", l: "{space.025}" },
              },
            },
            children: [
              heatReading(
                kit,
                `${count === null ? "Unreported" : "Count"}: ${label} / ${classes[col]}`,
                count === null ? "n/a" : integer.format(count),
                count === null ? "missing" : rampFill(scale.ramp, scale.stepOf(count)),
                topError > 0 && count === topError && at !== col ? "emphasised" : "default",
              ),
            ],
          })),
        ],
      })),
    ]
    const grid = ruledGrid(
      kit,
      "Class counts",
      Array.from({ length: classes.length + 1 }, () => "hug"),
      rows,
    )
    const usedSteps = new Set(observed.map(scale.stepOf))
    const entries = rampSteps.flatMap((step, at) => {
      if (!usedSteps.has(step)) return []
      const [low, upper] = scale.ranges[at]!
      const high = Math.min(upper, maxCount)
      const words = low === high ? integer.format(low) : `${integer.format(low)}–${integer.format(high)}`
      return [
        {
          part: "heat-cell" as const,
          words,
          label: `Ticket count scale range ${String(step)}`,
          props: { fill: rampFill(scale.ramp, step) },
        },
      ]
    })
    const key =
      entries.length === 0
        ? []
        : [
            axis(kit, "Key label", "**Count**"),
            kit.part(
              "legend",
              { name: "Ticket count scale", flow: "column", entries },
              { sizing: { w: "hug", h: "hug" } },
            ),
          ]
    return {
      type: "frame",
      name: "Confusion matrix",
      props: {
        box: { ...origin, w: "{layout.region.confusionMatrix.w}", h: "{sizing.confusionMatrix.minimum.h}" },
        sizing: { w: "fixed", h: "hug" },
        layout: { ...stacked, gap: "{space.100}" },
      },
      children: [
        ...(title === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "smaller" })]),
        kit.part("label", { name: "Subtitle", text: subtitle, size: "caption", emphasis: "muted" }),
        rowFrame(
          "Matrix and key",
          { sizing: { w: "fill", h: "hug" }, gap: "{space.600}", padding: none, align: "center-center" },
          [
            { ...grid, props: { ...grid.props, sizing: { w: "hug", h: "hug" } } },
            {
              type: "frame",
              name: "Key",
              props: { sizing: { w: "hug", h: "hug" }, layout: { ...stacked, gap: "{space.100}" } },
              children: [
                ...key,
                ...(observed.length === classes.length ** 2 ? [] : [axis(kit, "Unavailable key", "n/a = unreported")]),
              ],
            },
          ],
        ),
      ],
    }
  },
})
