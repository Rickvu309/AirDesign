import { expect, it } from "vitest"
import { formats, styles } from "../index.js"
import { cards, sheetsOf } from "./cards.js"
import { layersOf } from "./layers.js"
import { processFlow } from "../blocks/explain/process-flow/testing/measure.js"
import { variantsOf } from "./samples.js"

const planned: readonly (readonly [string, string])[] = [
  ["kpi", "row"],
  ["bar", "grouped"],
  ["bar", "stacked"],
  ["column", "grouped"],
  ["stacked-column", "100%"],
  ["pie", "donut"],
  ["process-flow", "chevron"],
  ["comparison", "versus"],
  ["list", "number"],
]

it("declares every planned variant", () => {
  expect(planned.filter(([block, variant]) => !variantsOf(block).includes(variant))).toEqual([])
})

function namedVariants(all: ReturnType<typeof cards>) {
  const expected = new Map<string, Set<string>>()
  for (const [name, card] of all) {
    const mentions = [
      ...(card.variants ?? []),
      ...card.rules.flatMap(({ variants, exceptVariants }) => [
        ...(variants ?? []),
        ...Object.keys(exceptVariants ?? {}),
      ]),
    ]
    for (const mention of mentions) {
      const slash = mention.indexOf("/")
      const [block, variant] = slash === -1 ? [name, mention] : [mention.slice(0, slash), mention.slice(slash + 1)]
      const variants = expected.get(block) ?? new Set<string>()
      variants.add(variant)
      expected.set(block, variants)
    }
  }
  return [...expected]
}

const all = cards()
const named = namedVariants(all)

it("draws and inventories every variant named on a quality card", () => {
  expect(
    named.flatMap(([block, variants]) =>
      [...variants].filter((variant) => !variantsOf(block).includes(variant)).map((variant) => `${block}/${variant}`),
    ),
  ).toEqual([])
})

it.each(named.flatMap(([name, variants]) => formats.map((format) => ({ name, variants, format }))))(
  "draws every card variant for $name in $format.name",
  ({ name, variants, format }) => {
    const sheets = sheetsOf(name, all, format).map((sheet) => sheet.variant)
    expect(sheets).toEqual(expect.arrayContaining([...variants]))
  },
)

it("keeps the chevron steps and their details aligned within the process card's ranges", () => {
  const name = "process-flow"
  const measures = cards().get(name)!.measures
  const looks = styles.flatMap(({ theme, variants }) => [theme, ...variants.map(({ theme }) => theme)])
  for (const theme of looks)
    for (const format of formats) {
      const layers = layersOf(name, theme, format, "chevron")
      const steps = layers.filter(
        ({ parent, shape }) =>
          parent === layers.find(({ name }) => name === "Steps")?.id && (shape === "chevron" || shape === "homePlate"),
      )
      const hows = layers.filter(({ parent }) => parent === layers.find(({ name }) => name === "Hows")?.id)
      expect(steps.length).toBeGreaterThanOrEqual(3)
      expect(steps.map(({ box }) => [box.x, box.w])).toEqual(hows.map(({ box }) => [box.x, box.w]))
      for (const { id, min, max } of measures) {
        const measure = Object.entries(processFlow).find(([which]) => which === id)?.[1]
        expect(measure, id).toBeDefined()
        for (const value of measure?.(layers, format.size) ?? []) {
          expect(value, `${id} in ${format.name}`).toBeGreaterThanOrEqual(min)
          expect(value, `${id} in ${format.name}`).toBeLessThanOrEqual(max)
        }
      }
    }
})
