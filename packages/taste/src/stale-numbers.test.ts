import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, formats, startRules, styles, variablesOf } from "./index.js"
import { drawsPerCheck, printsOtherNumber, staleNumbers } from "./stale-numbers.js"
import { measure, textsOf, typedOver } from "./testing/hand-edits.js"

it.each([
  ["431 tỷ", "431"],
  ["1,350", "1.35K"],
  ["1.4K", "1,350"],
  ["45%", "0.45"],
  ["Growth +7%", "Growth +6.9%"],
  ["Q4 26: 59 tỷ", "59"],
  ["431 (+12% on plan)", "431"],
  ["n/a", "431"],
  ["1.350", "1,350"],
  ["$59M", "59"],
  ["(9)", "−9.0"],
  ["(59)", "59"],
])("reads %j as printing the number in %j", (kept, data) => {
  expect(printsOtherNumber(kept, data)).toBe(false)
})

it.each([
  ["431 tỷ", "455"],
  ["440", "431"],
  ["1.4K", "1,250"],
  ["45%", "0.52"],
  ["Tăng trưởng +70%", "+64%"],
  ["-5", "5"],
  ["$64M", "59"],
  ["(10)", "−9.0"],
  ["7–19%", "0–19%"],
])("reads %j as printing another number than %j", (kept, data) => {
  expect(printsOtherNumber(kept, data)).toBe(true)
})

const deck = { theme: styles[0]!.theme, size: formats[0]!.size }

function fresh(name: string, props: object): doom.Doom {
  const tree = block(name, props, deck)
  const marked = { ...tree, props: { ...(tree.props as object), hand: { block: true } } } as doom.TreeNode
  return doom.doomFromTree({ ...deck, slides: [{ name, children: [marked] }] }).doom
}

const bridge = {
  start: ["FY25", 58],
  steps: [
    ["Price", 14],
    ["Volume", 11],
    ["Rent", -9],
  ],
  end: "FY26",
}
const propsOf = (name: string) => (name === "waterfall" ? bridge : {})

const staleOf = (fold: doom.Doom) =>
  staleNumbers(
    fold,
    doom.slidesOf(fold).map(({ id }) => id),
  ).found.map(({ kept, data }) => [kept, data])

it.each([
  ["waterfall", "74", "80", [["80", "74"]]],
  ["stacked-column", "122", "130", [["130", "122"]]],
  ["stacked-column", "122", "0.12K", []],
  ["line", "4.0", "4.2", [["4.2", "4.0"]]],
  ["line", "+1.2 pts", "+1.5 pts", [["+1.5 pts", "+1.2 pts"]]],
  ["line", "4.5 Pilot stores", "Pilot stores, 4.5", []],
  ["stacked-column", "Cloud", "Cloud 2", []],
  ["waterfall", "Cash fell to $52M by September on outflows in May and July", "Cash fell to $40M", []],
])("in a %s, reads %j typed as %j", (name, shown, typed, found) => {
  expect(staleOf(typedOver(fresh(name, propsOf(name)), shown, typed))).toEqual(found)
})

it("says nothing of a retyped number in a block saved before marks, which carries none", () => {
  const tree = block("waterfall", bridge, deck)
  const retyped = JSON.parse(JSON.stringify(tree).replace('"chars":"74"', '"chars":"80"')) as doom.TreeNode
  const fold = doom.doomFromTree({ ...deck, slides: [{ name: "old", children: [retyped] }] }).doom
  expect(textsOf(fold)).toContain("80")
  expect(staleOf(fold)).toEqual([])
})

it("draws a few blocks in one check, names the slide it left, and goes on from there the next time", () => {
  const charts = Array.from({ length: 12 }, (_, at) => {
    const tree = block("column", { rows: [["Q1", 101 + at]] }, deck)
    return { ...tree, props: { ...(tree.props as object), hand: { block: true } } } as doom.TreeNode
  })
  let fold = doom.doomFromTree({
    ...deck,
    slides: charts.map((chart, at) => ({ name: `S${String(at)}`, children: [chart] })),
  }).doom
  for (let at = 0; at < charts.length; at += 1) {
    const label = [...fold.nodes.values()].find((node) => doom.propOf(node, "text")?.chars === String(101 + at))!
    const text = doom.propOf(label, "text")!
    const typed = { ...text, chars: String(201 + at), spans: text.spans.map((span) => ({ ...span, end: 3 })) }
    const landing = doom.land(fold, [{ node: label.id, prop: "text", value: typed }], {
      author: { kind: "person", id: "many" },
      once: `many-${String(at)}`,
      measure,
      starts: startRules,
      variables: variablesOf,
    })
    if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
    fold = landing.after
  }
  const slides = doom.slidesOf(fold).map(({ id }) => id)
  const first = staleNumbers(fold, slides)
  expect(first.found).toHaveLength(drawsPerCheck)
  expect(first.unchecked).toEqual(slides.slice(drawsPerCheck))
  const next = staleNumbers(fold, slides)
  expect(next.found).toHaveLength(charts.length)
  expect(next.unchecked).toEqual([])
})

it("names a block whose stored data draws more layers than one drawing holds as too large to redraw", () => {
  const typed = typedOver(fresh("waterfall", bridge), "74", "80")
  const root = [...typed.nodes.values()].find((node) => doom.propOf(node, "origin") !== undefined)!
  const steps = Array.from({ length: 998 }, (_, at) => [`s${String(at)}`, at % 2 === 0 ? 3 : -2])
  const planted = doom.land(
    typed,
    [{ node: root.id, prop: "origin", value: { block: "waterfall", props: { steps } } }],
    {
      author: { kind: "person", id: "tab" },
      once: "planted",
      measure,
      starts: startRules,
      variables: variablesOf,
    },
  )
  if (doom.isRefusal(planted)) throw new Error(JSON.stringify(planted))
  const slides = doom.slidesOf(planted.after).map(({ id }) => id)
  expect(staleNumbers(planted.after, slides)).toEqual({ found: [], unchecked: [], undrawn: [root.id] })
})
