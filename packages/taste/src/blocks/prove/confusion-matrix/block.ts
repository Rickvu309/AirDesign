import { advise, BlockPropertyError, filled, list, names, reference, text, counts } from "../../../tree/index.js"
import { type Child, type LayoutFrame, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { rampFill, rampSteps } from "../../../tree/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { heatReading } from "../../../families/tables/index.js"
import { none, ruledGrid, stacked, type RuledRow } from "../../../families/tables/index.js"

const rules = counts({ fewest: 2, regular: 3, most: 5, listed: 14, maxCount: 9_999_999 })
const advice = "Use a table of the most common errors or show a smaller matrix and name the subset."
const integer = new Intl.NumberFormat("en-US")
const stub = "{sizing.confusionMatrix.stub.w}"
const headPadding = { ...none, t: "{space.075}", b: "{space.075}" } as const
const origin = { x: 0, y: 0, rotation: 0, flipH: false, flipV: false } as const

const compact = "{sizing.confusionMatrix.compact}"

function slot(
  name: string,
  row: number,
  col: number,
  w: `{${string}}`,
  child: Child,
  h?: number | `{${string}}`,
): LayoutFrame {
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
  evidence: ["Predicted and actual class counts"],
  purpose: "Show which classes a classifier gets right and which it confuses.",
  guidance:
    "Name the dataset and evaluation split in the subtitle. Each class appears in the same order down the rows (actual) and across the columns (predicted). Give a whole count for every intersection, including zero. Use null for an unreported count. Keep class names short and distinct.",
  layout: "grid",
  minimum: ({ classes }, _form, kit) =>
    classes.length > rules.regular
      ? {
          w:
            classes.length > rules.most
              ? Math.max(
                  kit.number("{sizing.confusionMatrix.w}"),
                  kit.number(stub) + classes.length * kit.number(compact),
                )
              : "{sizing.confusionMatrix.w}",
          h:
            classes.length >= rules.most
              ? "{sizing.confusionMatrix.minimum.fiveClasses.h}"
              : "{sizing.confusionMatrix.minimum.fourClasses.h}",
        }
      : { w: "{sizing.confusionMatrix.minimum.w}", h: "{sizing.confusionMatrix.minimum.h}" },
  props: {
    title: text("Shipping misread as returns is the top error", titleMeaning),
    subtitle: filled("US support test set, 2,400 held-out tickets, 2025", "the dataset, evaluation split and period"),
    classes: names(
      ["Billing", "Returns", "Shipping"],
      { min: rules.fewest, max: rules.listed },
      `short, distinct class names, up to ${String(rules.most)} reading best. ${advice}`,
    ),
    counts: list(
      list(reference(null, "a nonnegative whole count, or null for unreported"), [], rules.listed),
      [
        [780, 20, 0],
        [12, 720, 68],
        [9, 141, 650],
      ],
      rules.listed,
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
    if (classes.length > rules.most)
      advise(
        "classes",
        "block-count",
        `${String(classes.length)} classes are more than the ${String(rules.most)} a confusion matrix reads well with. ${advice}`,
      )
    const crowded = classes.length > rules.most
    const size: `{${string}}` = classes.length > rules.regular ? compact : "{sizing.confusionMatrix.cell}"
    const height = crowded ? kit.number("{sizing.confusionMatrix.crowdedRows.h}") / classes.length : size
    const maxCount = Math.max(0, ...observed)
    const topError = Math.max(
      0,
      ...counts.flatMap((row, actual) => row.map((count, predicted) => (actual === predicted ? 0 : (count ?? 0)))),
    )
    const stepOf = (count: number) =>
      rampSteps[
        Math.min(rampSteps.length - 1, Math.floor((Math.sqrt(count) / Math.sqrt(maxCount || 1)) * rampSteps.length))
      ]!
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
          slot(`Actual slot: ${label}`, row, 0, stub, axis(kit, `Actual: ${label}`, label), height),
          ...counts[at]!.map((count, col): LayoutFrame => ({
            type: "frame",
            name: `Tile: ${JSON.stringify([label, classes[col]])}`,
            props: {
              box: { ...origin, w: size, h: height },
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
                count === null ? "missing" : rampFill("sequential", stepOf(count)),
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
    return {
      type: "frame",
      name: "Confusion matrix",
      props: {
        box: {
          ...origin,
          w: crowded ? "{layout.region.body.w}" : "{layout.region.confusionMatrix.w}",
          h: "{sizing.confusionMatrix.minimum.h}",
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { ...stacked, gap: "{space.100}" },
      },
      children: [
        ...(title === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "smaller" })]),
        kit.part("label", { name: "Subtitle", text: subtitle, size: "caption", emphasis: "muted" }),
        rowFrame(
          "Matrix and key",
          { sizing: { w: "fill", h: "hug" }, gap: "{space.600}", padding: none, align: "bottom-left" },
          [
            { ...grid, props: { ...grid.props, sizing: { w: "hug", h: "hug" } } },
            ...(observed.length === classes.length ** 2 ? [] : [axis(kit, "Unavailable key", "n/a = unreported")]),
          ],
        ),
      ],
    }
  },
})
