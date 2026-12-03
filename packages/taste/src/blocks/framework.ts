import {
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  filled,
  type Item,
  items,
  keysOf,
  counts,
} from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const rules = counts({ fewest: 3, most: 9, points: 4, wide: 3, square: 4 })
const notAssessed = "Not yet assessed"

type Element = Item<"name" | "findings">

const pointsOf = ({ findings }: Element) =>
  findings
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")

function box(
  kit: Kit,
  element: Element,
  key: string,
  cell: { readonly row: number; readonly col: number; readonly colSpan?: number },
  marker: ListMarker,
): Child {
  const points = pointsOf(element)
  return kit.part(
    "titled-box",
    { name: `Element: ${key}`, title: element.name.trim(), size: "small" },
    {
      sizing: { w: "fill", h: "fill" },
      cell,
      children: [
        points.length === 0
          ? kit.part("caption", { name: `Findings: ${key}`, text: notAssessed, emphasis: "muted" })
          : kit.part("list-item", { name: `Findings: ${key}`, text: points.join("\n"), size: "caption", marker }),
      ],
    },
  )
}

export const framework = defineBlock({
  name: "framework",
  need: "explain",
  purpose: "Apply a named model to a subject, one box per element.",
  guidance: `Name the model and its subject in model. Give every element of the model, in the model's own order, each with up to ${String(rules.points)} findings for this subject, one a line; an element with no finding yet reads ${notAssessed}. Put an element that spans all the others, such as an enabler, in enabler: it draws as one band under them. For strengths, weaknesses, opportunities and threats use the SWOT block.`,
  layout: "grid",
  minimum: { w: "{sizing.framework.minimum.w}" },
  props: {
    model: filled(
      "PESTLE: what drives UK heat pump demand to 2028",
      "the model's name and the subject it is applied to",
    ),
    elements: items(
      ["name", "findings"],
      [
        {
          name: "Political",
          findings: "A £7,500 grant covers each install until 2028\nSales of new gas boilers end in 2035",
        },
        {
          name: "Economic",
          findings: "Installs cost £10k-£14k before the grant\nRunning costs match gas at 2026 prices",
        },
        { name: "Social", findings: "Owners worry about noise and space\nInstallers are booked eight weeks ahead" },
        { name: "Technological", findings: "New units heat water to 70°C\nMost homes keep their radiators" },
        { name: "Legal", findings: "New homes must use low-carbon heat\nMost installs need no planning permission" },
        { name: "Environmental", findings: "Grid carbon falls each year\nOne install saves 2 tonnes of CO2 a year" },
      ],
      { min: rules.fewest, max: rules.most },
      [],
      "With two elements, compare them side by side; past nine, split the model across two slides by its own grouping or use a table with one row per element",
    ),
    enabler: items<"name" | "findings">(["name", "findings"], [], { min: 0, max: 1 }),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ model, elements, enabler, marker }, kit) => {
    const given = elements as readonly Element[]
    const named = given.map(({ name }) => name.trim())
    named.forEach((name, at) => {
      if (name === "") throw new BlockPropertyError("elements", "framework: name every element")
      if (named.indexOf(name) !== at)
        throw new BlockPropertyError("elements", `framework: "${name}" appears twice; give each element one box`)
    })
    for (const element of given)
      if (pointsOf(element).length > rules.points)
        throw new BlockPropertyError(
          "elements",
          `framework: "${element.name}" holds ${String(pointsOf(element).length)} findings; keep the ${String(rules.points)} that matter for this subject`,
        )
    const columns = given.length === rules.square ? 2 : Math.min(rules.wide, given.length)
    const rows = Math.ceil(given.length / columns)
    const [spanning] = enabler as readonly Element[]
    const keys = keysOf(named, undefined, spanning === undefined ? [] : [spanning.name.trim()])
    return {
      type: "frame",
      name: "Framework",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        kit.part("header", { size: "eyebrow", name: "Model", text: model }),
        {
          type: "frame",
          name: "Elements",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: Array.from({ length: columns }, () => ({ fr: 1 })),
              rows: Array.from({ length: rows + (spanning === undefined ? 0 : 1) }, () => "hug" as const),
              gap: "{space.200}",
              padding: flat,
            },
          },
          children: [
            ...given.map((element, at) =>
              box(kit, element, keys[at]!, { row: Math.floor(at / columns), col: at % columns }, marker),
            ),
            ...(spanning === undefined
              ? []
              : [box(kit, spanning, `${spanning.name.trim()} band`, { row: rows, col: 0, colSpan: columns }, marker)]),
          ],
        },
      ],
    }
  },
})
