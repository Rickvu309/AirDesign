import {
  pastMost,
  advise,
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  filled,
  type Item,
  items,
  keysOf,
  counts,
  quote,
} from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
const rules = counts({ fewest: 3, most: 9, points: 4, wide: 3, square: 4 })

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
      children:
        points.length === 0
          ? []
          : [kit.part("list-item", { name: `Findings: ${key}`, text: points.join("\n"), size: "caption", marker })],
    },
  )
}

export const framework = defineBlock({
  name: "framework",
  evidence: ["A model and facts for each of its parts"],
  purpose: "Apply a named model to a subject, one box per element.",
  guidance: `Name the model and its subject in model. Give every element of the model, in the model's own order, each with up to ${String(rules.points)} findings for this subject, one a line; keep an element with no finding yet and leave its findings empty: its box shows only its name. Put an element that spans all the others, such as an enabler, in enabler: it draws as one band under them. For strengths, weaknesses, opportunities and threats use the SWOT block.`,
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
      { min: rules.fewest, max: rules.most, deferMax: true, least: 1 },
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
        throw new BlockPropertyError("elements", `framework: ${quote(name)} appears twice; give each element one box`)
    })
    if (given.length < rules.fewest)
      advise(
        "elements",
        "block-count",
        `a model of ${String(given.length)} reads thin; a framework reads best with ${String(rules.fewest)} to ${String(rules.most)} elements. Add the missing elements, or compare two side by side.`,
      )
    pastMost("elements", given.length, rules.most, {
      things: "elements",
      reads: "a framework",
      fix: "Split the model across two slides by its own grouping, or use a table with one row per element.",
    })
    for (const element of [...given, ...(enabler as readonly Element[])])
      pastMost("elements", pointsOf(element).length, rules.points, {
        things: `findings in ${quote(element.name)}`,
        reads: "an element",
        fix: "Keep the ones that matter for this subject.",
      })
    const columns =
      given.length === rules.square
        ? 2
        : Math.min(Math.max(rules.wide, Math.ceil(given.length / rules.wide)), given.length)
    const rows = Math.ceil(given.length / columns)
    const [spanning] = enabler as readonly Element[]
    const keys = keysOf(named, undefined, spanning === undefined ? [] : [spanning.name.trim()])
    return columnFrame(
      "Framework",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
        kit.part("header", { name: "Model", text: model }),
        gridFrame(
          "Elements",
          {
            sizing: { w: "fill", h: "hug" },
            columns: Array.from({ length: columns }, () => ({ fr: 1 })),
            rows: Array.from({ length: rows + (spanning === undefined ? 0 : 1) }, () => "hug" as const),
            gap: given.length > rules.most ? "{space.150}" : "{space.200}",
          },
          [
            ...given.map((element, at) =>
              box(kit, element, keys[at]!, { row: Math.floor(at / columns), col: at % columns }, marker),
            ),
            ...(spanning === undefined
              ? []
              : [box(kit, spanning, `${spanning.name.trim()} band`, { row: rows, col: 0, colSpan: columns }, marker)]),
          ],
        ),
      ],
    )
  },
})
