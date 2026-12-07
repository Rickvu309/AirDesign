import { BlockPropertyError, type Item, counts, items, keysOf, text } from "../block-props.js"
import { type Child, type LayoutFrame, columnFrame, gridFrame, noPadding, originBox } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { isStrong, rampFill, rampSteps } from "../ramps.js"
import { defineBlock } from "./define-block.js"

const rules = counts({
  fewestSymptoms: 1,
  mostSymptoms: 4,
  fewestLevels: 2,
  mostLevels: 3,
})

type Symptom = Item<"name">
type Level = Item<"name" | "cause">

const columns = [{ fr: "{layout.region.iceberg.nameShare}" }, { fr: "{layout.region.iceberg.causeShare}" }] as const
const inset = {
  t: "{space.150}",
  r: "{inset.card}",
  b: "{space.150}",
  l: "{inset.card}",
} as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `iceberg: ${note}`)
}

function named(field: string, names: readonly string[], kind: string) {
  const trimmed = names.map((name) => name.trim())
  trimmed.forEach((name, at) => {
    if (name === "") refuse(field, `name ${kind} ${String(at + 1)}`)
    if (trimmed.indexOf(name) !== at) refuse(field, `two ${kind}s read "${name}"; give each its own words`)
  })
}

function checked(surface: string, symptoms: readonly Symptom[], levels: readonly Level[]) {
  if (surface.trim() === "") refuse("surface", 'name what shows above the waterline, such as "Events"')
  if (symptoms.length < rules.fewestSymptoms || symptoms.length > rules.mostSymptoms)
    refuse(
      "symptoms",
      `give ${String(rules.fewestSymptoms)} to ${String(rules.mostSymptoms)} visible symptoms; the tip stays small`,
    )
  if (levels.length < rules.fewestLevels || levels.length > rules.mostLevels)
    refuse(
      "levels",
      `give ${String(rules.fewestLevels)} to ${String(rules.mostLevels)} levels below the waterline, shallowest first; merge neighbours to fit`,
    )
  named(
    "symptoms",
    symptoms.map(({ name }) => name),
    "symptom",
  )
  named(
    "levels",
    levels.map(({ name }) => name),
    "level",
  )
  levels.forEach(({ name, cause }) => {
    if (cause.trim() === "") refuse("levels", `say in one line what "${name}" holds beneath the surface`)
  })
}

const stepsFor = (count: number) => rampSteps.filter((_, at) => (rampSteps.length - 1 - at) % 2 === 0).slice(-count)

function surfaceRow(kit: Kit, surface: string, symptoms: readonly Symptom[]): LayoutFrame {
  const keys = keysOf(symptoms.map(({ name }) => name))
  return gridFrame(
    "Above the waterline",
    {
      sizing: { w: "fill", h: "hug" },
      cell: { row: 0, col: 0 },
      columns,
      rows: ["hug"],
      padding: { ...inset, t: 0, r: 0 },
    },
    [
      columnFrame(
        "Surface name",
        {
          sizing: { w: "fill", h: "fill" },
          cell: { row: 0, col: 0 },
          align: "center-left",
        },
        [
          kit.part("label", {
            name: "Surface",
            text: surface,
            size: "heading-compact",
          }),
        ],
      ),
      gridFrame(
        "Symptoms",
        {
          sizing: { w: "fill", h: "hug" },
          cell: { row: 0, col: 1 },
          columns: symptoms.map(() => ({ fr: 1 })),
          rows: ["hug"],
          gap: "{gap.related}",
        },
        symptoms.map(({ name }, at) =>
          kit.part(
            "node",
            {
              name: `Symptom: ${keys[at]!}`,
              text: name,
              tone: "quiet",
              align: "center",
            },
            { sizing: { w: "fill", h: "fill" } },
          ),
        ),
      ),
    ],
  )
}

function waterline(kit: Kit, words: string): Child {
  return kit.part(
    "rule",
    { name: "Waterline", side: "bottom", emphasis: "emphasised" },
    {
      sizing: { w: "fill", h: "hug" },
      cell: { row: 1, col: 0 },
      layout: {
        mode: "row",
        align: "bottom-right",
        gap: 0,
        padding: { ...noPadding, b: "{space.100}" },
      },
      children: [
        kit.part("caption", {
          name: "Waterline words",
          text: words,
          align: "right",
        }),
      ],
    },
  )
}

function level(kit: Kit, { name, cause }: Level, key: string, at: number, step: (typeof rampSteps)[number]): Child {
  const fill = rampFill("sequential", step)
  const on = isStrong(fill) ? "accent" : "page"
  return gridFrame(
    `Level: ${key}`,
    {
      sizing: { w: "fill", h: "fill" },
      cell: { row: at + 2, col: 0 },
      columns: [{ fr: 1 }],
      rows: [{ fr: 1 }],
      padding: noPadding,
    },
    [
      kit.part("heat-cell", { name: `Depth: ${key}`, fill, missing: "blank" }, { cell: { row: 0, col: 0 } }),
      gridFrame(
        `Words: ${key}`,
        {
          sizing: { w: "fill", h: "fill" },
          cell: { row: 0, col: 0 },
          columns,
          rows: [{ fr: 1 }],
          padding: inset,
        },
        [
          columnFrame(
            `Name: ${key}`,
            {
              sizing: { w: "fill", h: "fill" },
              cell: { row: 0, col: 0 },
              align: "center-left",
            },
            [
              kit.part("label", {
                name: `Level: ${key} name`,
                text: name,
                size: "heading-compact",
                on,
              }),
            ],
          ),
          columnFrame(
            `Cause: ${key}`,
            {
              sizing: { w: "fill", h: "fill" },
              cell: { row: 0, col: 1 },
              align: "center-left",
            },
            [
              kit.part("label", {
                name: `Level: ${key} cause`,
                text: cause,
                on,
              }),
            ],
          ),
        ],
      ),
    ],
  )
}

export const iceberg = defineBlock({
  name: "iceberg",
  need: "explain",
  purpose: "Separate what is visible from the causes beneath the surface.",
  guidance:
    "Name the visible level in surface and give one to four symptoms a reader already sees, each a short measured fact. List two or three levels below the waterline, shallowest first, such as patterns, structures and mindsets, each with one line on what it holds. Deeper levels are drawn darker. Use fishbone to sort many candidate causes of one problem, cause-and-effect to argue which causes produced it, and layers for a stack where each level serves the one above.",
  layout: "sequence",
  minimum: { w: "{sizing.iceberg.minimum.w}", h: "{sizing.iceberg.minimum.h}" },
  props: {
    surface: text("Events"),
    symptoms: items(
      ["name"],
      [
        { name: "Churn up to 4.1% a month" },
        { name: "Complaints up 38% since Q1" },
        { name: "Branch satisfaction down 12 points" },
      ],
      { min: rules.fewestSymptoms, max: rules.mostSymptoms },
    ),
    waterline: text("Deeper causes take longer to change, and move more when they do"),
    levels: items(
      ["name", "cause"],
      [
        {
          name: "Patterns",
          cause: "Churn spikes two weeks after each fee change, then settles higher",
        },
        {
          name: "Structures",
          cause: "Pricing is set on fee income, and no team owns retention",
        },
        {
          name: "Mindsets",
          cause: "Leaders treat customers as accounts to earn from, not relationships to keep",
        },
      ],
      { min: rules.fewestLevels, max: rules.mostLevels },
    ),
  },
  variants: [],
  build: ({ surface, symptoms, waterline: words, levels }, kit) => {
    checked(surface, symptoms, levels)
    const keys = keysOf(levels.map(({ name }) => name))
    const steps = stepsFor(levels.length)
    return gridFrame(
      "Iceberg",
      {
        box: originBox("{layout.region.body.w}", "{layout.region.body.h}"),
        sizing: { w: "fixed", h: "fixed" },
        columns: [{ fr: 1 }],
        rows: ["hug", "hug", ...levels.map(() => ({ fr: 1 }))],
        gap: 0,
      },
      [
        surfaceRow(kit, surface, symptoms),
        waterline(kit, words),
        ...levels.map((each, at) => level(kit, each, keys[at]!, at, steps[at]!)),
      ],
    )
  },
})
