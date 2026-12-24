import { expect, it } from "vitest"

import { placed, rebuilt, textsOf, typedOver, typedWords } from "./testing/hand-edits.js"

const bands = [
  ["30", [44, 44, 44, 44, 44, 44], [49, 51, 53, 55, 57, 59]],
  ["60", [42, 41, 40, 39, 38, 37], [51, 54, 57, 60, 63, 66]],
  ["90", [39, 37, 35, 33, 31, 29], [54, 58, 62, 66, 70, 74]],
]
const periods = ["2021", "2022", "2023"]
const tracks = (names: readonly string[], top: number) => ({
  periods,
  series: names.map((name) => [name, [0, 5, top]]),
})
const regions = ["A", "B", "C", "D", "E", "F", "G", "H"]
const causes = (most: number) => ({
  causes: [
    ["Late parts", most],
    ["Wrong label", 20],
    ["Torn box", 10],
  ],
})

it.each([
  ["fan-chart", { bands: bands.slice(1) }, { bands: bands.slice(1, 2) }, "60"],
  ["fan-chart", { bands: bands.slice(1) }, { bands: bands.slice(1, 2) }, "60% band"],
  ["line", tracks(["A"], 12), tracks(["A"], 24), "10"],
  ["small-multiples", tracks(regions, 12), tracks(regions, 24), "10%"],
  ["line", tracks(["A"], 12), { ...tracks(["A"], 24), suffix: "%" }, "10"],
  ["pareto", causes(70), causes(170), "50%"],
])("keeps a hand edit on its %s label when the scale changes: %#", (name, base, next, label) => {
  const before = placed(name, base)
  const fresh = placed(name, next)
  expect(textsOf(before)).toContain(label)
  expect(textsOf(fresh)).toContain(label)
  const after = rebuilt(typedOver(before, label, typedWords), next)
  expect(textsOf(after)).toEqual(textsOf(typedOver(fresh, label, typedWords)))
})

it("drops the words typed on a tick the new scale no longer has", () => {
  const next = { bands }
  const after = rebuilt(typedOver(placed("fan-chart", { bands: bands.slice(0, 2) }), "30", typedWords), next)
  expect(textsOf(after)).toEqual(textsOf(placed("fan-chart", next)))
})

const margins = (label: string) => ({
  variant: "row",
  figures: [
    { value: "41%", label, reference: "+6 pts" },
    { value: "$18M", label: "Revenue", reference: "+$2M" },
  ],
})

it.each([
  ["single", { label: "Gross margin" }, { label: "Operating margin" }],
  ["row", margins("Gross margin"), margins("Operating margin")],
])("keeps the words typed on a %s figure's value when its label is renamed", (_, base, next) => {
  const after = rebuilt(typedOver(placed("kpi", base), "41%", typedWords), next)
  expect(textsOf(after)).toEqual(textsOf(typedOver(placed("kpi", next), "41%", typedWords)))
})
