import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"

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

it("needs a STRIDE kind, a target in the drawing and a stated response", () => {
  expect(() => block("threat-model", { ...props, threats: [{ ...threats[0], kind: "Fraud" }] }, deck)).toThrow(
    /STRIDE kind/,
  )
  expect(() => block("threat-model", { ...props, threats: [{ ...threats[0], on: "Payments" }] }, deck)).toThrow(
    /pin "Payments"/,
  )
  expect(() => block("threat-model", { ...props, threats: [{ ...threats[0], response: "Use TLS" }] }, deck)).toThrow(
    /Mitigate: /,
  )
})

it("writes Mitigation to be defined and pins a crossing threat on the trust boundary", () => {
  const tree = block("threat-model", props, deck)
  expect(named(named(tree, "Threat: Prices edited in the form"), "Words")?.props.text.chars).toBe(
    "Tampering\nPrices edited in the form\nMitigation to be defined",
  )
  const pin = named(tree, "Pin: Prices edited in the form")!.props.box
  const line = named(tree, "Trust boundary: Internet | Shop VPC")!.props.box
  expect(pin.x + pin.w / 2).toBeCloseTo(line.x + line.w / 2)
})

it("keeps every element of a zone on its side of the boundary", () => {
  const swapped = [elements[1]!, elements[0]!, elements[2]!]
  const tree = block("threat-model", { ...props, elements: swapped }, deck)
  const line = named(tree, "Trust boundary: Internet | Shop VPC")!.props.box
  expect(named(tree, "DFD node: Shopper")!.props.box.x).toBeLessThan(line.x)
  expect(named(tree, "DFD node: Checkout")!.props.box.x).toBeGreaterThan(line.x)
})
