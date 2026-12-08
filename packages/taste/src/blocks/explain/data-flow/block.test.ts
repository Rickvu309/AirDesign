import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"

const deck = { size: formats[0]!.size, theme: styles[0]!.theme }
const elements = [
  { name: "Customer", layer: "parent", type: "entity" },
  { name: "Fill order", layer: "parent", type: "process", number: "2" },
  { name: "Reserve units", layer: "child", type: "process", number: "2.1" },
  { name: "Make receipt", layer: "child", type: "process", number: "2.2" },
  { name: "Ledger", layer: "child", type: "store" },
]
const links = [{ from: "Customer", to: "Fill order", says: "Order lines" }]
const childLinks = [
  { from: "Customer", to: "Reserve units", says: "Order lines" },
  { from: "Reserve units", to: "Make receipt", says: "Order status" },
  { from: "Reserve units", to: "Ledger", says: "Stock hold" },
]
const props = { elements, links, childLinks, expand: "Fill order" }

it("requires the expanded process to conserve the parent payload and direction", () => {
  expect(() => block("data-flow", props, deck)).not.toThrow()
  for (const exchanged of [
    { from: "Reserve units", to: "Customer", says: "Order lines" },
    { from: "Customer", to: "Reserve units", says: "Customer order" },
  ])
    expect(() => block("data-flow", { ...props, childLinks: [exchanged, ...childLinks.slice(1)] }, deck)).toThrow(
      /unbalanced expansion.*Order lines/,
    )
})

it("requires the DFD roles and numbered child processes", () => {
  expect(() => block("data-flow", { ...props, elements: elements.slice(0, -1) }, deck)).toThrow(/store.*flowchart/)
  const renumbered = elements.map((node) => (node.number === "2.1" ? { ...node, number: "3.1" } : node))
  expect(() => block("data-flow", { ...props, elements: renumbered }, deck)).toThrow(/number.*2\./)
  expect(() => block("data-flow", { ...props, zones: [{ name: "Public" }] }, deck)).toThrow(/use threat-model/i)
})

it("draws four subprocesses and two stores with the same interfaces as the parent", () => {
  const expanded = {
    ...props,
    heading: "Shipment picks follow stock and carrier records",
    elements: [
      ...elements.slice(0, 2),
      { name: "Warehouse", layer: "parent", type: "entity" },
      { name: "Scan items", layer: "child", type: "process", number: "2.1" },
      { name: "Check bins", layer: "child", type: "process", number: "2.2" },
      { name: "Match bins", layer: "child", type: "process", number: "2.3" },
      { name: "List picks", layer: "child", type: "process", number: "2.4" },
      { name: "Stock ledger", layer: "child", type: "store" },
      { name: "Carrier file", layer: "child", type: "store" },
    ],
    links: [...links, { from: "Fill order", to: "Warehouse", says: "Pick list" }],
    childLinks: [
      { from: "Customer", to: "Scan items", says: "Order lines" },
      { from: "Scan items", to: "Match bins", says: "Item codes" },
      { from: "Stock ledger", to: "Check bins", says: "Stock" },
      { from: "Check bins", to: "Carrier file", says: "Routing" },
      { from: "Check bins", to: "Match bins", says: "Bins" },
      { from: "Match bins", to: "List picks", says: "Held units" },
      { from: "List picks", to: "Warehouse", says: "Pick list" },
    ],
  }
  expect(() => block("data-flow", expanded, deck)).not.toThrow()
})

it("keeps the store read and write separate when they join the same process", () => {
  const reply = { from: "Ledger", to: "Reserve units", says: "Stock rows" }
  expect(() => block("data-flow", { ...props, childLinks: [...childLinks, reply] }, deck)).not.toThrow()
})
