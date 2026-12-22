import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const deck = { size: formats[0]!.size, theme: styles[0]!.theme }
const zones = [{ name: "Internet" }, { name: "Shop VPC" }]
const elements = [
  { name: "Shopper", type: "entity", zone: "Internet" },
  { name: "Checkout", type: "process", zone: "Shop VPC", number: "1.0" },
  { name: "Orders", type: "store", zone: "Shop VPC" },
]
const links = [
  { from: "Shopper", to: "Checkout", says: "Card form" },
  { from: "Checkout", to: "Orders", says: "Order row" },
]
const threats = [{ on: "Card form", kind: "tampering", says: "Prices edited in the form" }]
const props = { heading: "The card form crossing is unmitigated", zones, elements, links, threats }

const named = (tree: unknown, name: string): Record<string, any> | undefined => {
  const node = tree as { name?: string; children?: unknown[] }
  if (node.name === name) return node as Record<string, any>
  return node.children?.map((child) => named(child, name)).find((found) => found !== undefined)
}

it("draws the sample in every style and format", () => {
  for (const size of formats.map((format) => format.size))
    for (const { theme } of styles) expect(() => block("threat-model", {}, { size, theme })).not.toThrow()
})

it("refuses a brief without threats and names the close block", () => {
  expect(() => block("threat-model", { zones, elements, links }, deck)).toThrow(/no threats.*data-flow/)
  expect(() => block("threat-model", { zones, elements, links, threats: [] }, deck)).toThrow(/data-flow/)
  expect(() => block("threat-model", { zones }, deck)).toThrow(/trust-zones/)
  expect(() => block("threat-model", { ...props, threats: [{ ...threats[0], likelihood: "high" }] }, deck)).toThrow(
    /risk-matrix/,
  )
})

it("needs a STRIDE kind and a target in the drawing, and notes an unstated response", () => {
  expect(() => block("threat-model", { ...props, threats: [{ ...threats[0], kind: "Fraud" }] }, deck)).toThrow(
    /STRIDE kind/,
  )
  expect(() => block("threat-model", { ...props, threats: [{ ...threats[0], on: "Payments" }] }, deck)).toThrow(
    /pin "Payments"/,
  )
  const vague = notedDraw("threat-model", { ...props, threats: [{ ...threats[0], response: "Use TLS" }] })
  expect(vague).toMatchObject({ refused: undefined, problems: [] })
  expect(vague.notes).toEqual([{ field: "threats", code: "block-words", note: expect.stringContaining("Mitigate: ") }])
})

it("prints no response for a threat without one and pins a crossing threat beside the trust boundary", () => {
  const tree = block("threat-model", props, deck)
  expect(named(tree, "Threat: Prices edited in the form")?.props.text.chars).toBe(
    "1. Tampering: Prices edited in the form",
  )
  const pin = named(tree, "Pin: Prices edited in the form")!.props.box
  const line = named(tree, "Trust boundary: Internet | Shop VPC")!.props.box
  expect(Math.abs(pin.x + pin.w / 2 - line.x)).toBeLessThanOrEqual(pin.w)
})

it("keeps every element of a zone on its side of the boundary", () => {
  const swapped = [elements[1]!, elements[0]!, elements[2]!]
  const tree = block("threat-model", { ...props, elements: swapped }, deck)
  const line = named(tree, "Trust boundary: Internet | Shop VPC")!.props.box
  expect(named(tree, "DFD node: Shopper")!.props.box.x).toBeLessThan(line.x)
  expect(named(tree, "DFD node: Checkout")!.props.box.x).toBeGreaterThan(line.x)
})

it("draws one zone with a note, and refuses a fifth threat whose pin overlaps and a seventh element", () => {
  expect(notedDraw("threat-model", {}).notes).toEqual([])
  const one = notedDraw("threat-model", {
    ...props,
    zones: zones.slice(0, 1),
    elements: elements.map((each) => ({ ...each, zone: "Internet" })),
  })
  expect(one).toMatchObject({ refused: undefined, problems: [] })
  expect(one.notes).toEqual([{ field: "zones", code: "block-count", note: expect.stringContaining("1 trust zone") }])
  const five = notedDraw("threat-model", {
    ...props,
    threats: Array.from({ length: 5 }, (_, at) => ({ ...threats[0], says: `Fault ${String(at + 1)}` })),
  })
  expect(five.notes).toEqual([{ field: "threats", code: "block-count", note: expect.stringContaining("5 threats") }])
  expect(five.refused).toMatch(/^box: .*overlaps/)
  const extra = Array.from({ length: 4 }, (_, at) => `Log ${String(at + 1)}`)
  const seven = notedDraw("threat-model", {
    ...props,
    elements: [...elements, ...extra.map((name) => ({ name, type: "store", zone: "Shop VPC" }))],
    links: [...links, ...extra.map((name) => ({ from: "Checkout", to: name, says: `Row ${name}` }))],
  })
  expect(seven.notes).toContainEqual(expect.objectContaining({ note: expect.stringContaining("7 elements") }))
  expect(seven.refused).toMatch(/^box\.w: .*more room/)
})
