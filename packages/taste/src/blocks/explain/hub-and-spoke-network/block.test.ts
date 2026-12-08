import { expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"

const name = "hub-and-spoke-network"
const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
const defaults = Object.fromEntries(
  Object.entries(blockOf(name)!.props).map(([key, { default: value }]) => [key, value]),
)
type Part = { readonly name: string; readonly layer: string; readonly zone: string; readonly type: string }
const elements = defaults.elements as readonly Part[]
const links = defaults.links as readonly { readonly from: string; readonly to: string; readonly over: string }[]
const looks = formats.flatMap(({ name, size }) =>
  styles.map(({ id, theme }) => [`${name}/${id}`, theme, size] as const),
)
const two = {
  elements: elements.filter(({ name }) => name !== "Admin portal" && name !== "Azure SQL"),
  links: links.filter(({ from, to }) => from !== "Admin portal" && to !== "Azure SQL"),
}

it.each(looks)("draws four spokes and two spokes at the minimum box and in the full body on %s", (_, theme, size) => {
  const variables = variablesOf(theme, size)
  const smallest = {
    w: Number(variables["sizing.hubAndSpokeNetwork.minimum.w"]),
    h: Number(variables["sizing.hubAndSpokeNetwork.minimum.h"]),
  }
  for (const props of [{}, two])
    for (const room of [smallest, {}]) expect(drawn(name, props, theme, size, room).problems).toEqual([])
})

it("draws the spoke-to-spoke route level from the source spoke through the hub control to the destination", () => {
  const { named } = drawn(name, {}, deck.theme, deck.size)
  const [source, control, target] = ["Web app", "Azure Firewall", "Shop API"].map(named)
  expect([control!.y, target!.y]).toEqual([source!.y, source!.y])
  expect(source!.x).toBeLessThan(control!.x)
  expect(control!.x).toBeLessThan(target!.x)
  expect(named("Admin 10.3.0.0/16").y).toBeGreaterThan(named("Web 10.1.0.0/16").y)
})

it("asks for a route policy that names the destination and the next hop", () => {
  expect(() => block(name, { route: "" }, deck)).toThrow(/route policy.*"10\.2\.0\.0\/16 via Azure Firewall"/)
  expect(() => block(name, { route: "10.4.0.0/16 via Azure Firewall" }, deck)).toThrow(/route policy/)
  expect(() => block(name, { route: "10.2.0.0/16 via the hub" }, deck)).toThrow(/route policy/)
  expect(() => block(name, { route: "10.2.0.0/16 next hop Azure Firewall" }, deck)).not.toThrow()
})

it("asks for a forwarding control in the hub and sends a generic hub to hub-and-spoke", () => {
  const plain = elements.map((part) => (part.name === "Azure Firewall" ? { ...part, type: "Shared service" } : part))
  expect(() => block(name, { elements: plain }, deck)).toThrow(/firewall or transit gateway.*use hub-and-spoke/)
})

it("asks for a spoke-to-spoke path through the hub control", () => {
  expect(() => block(name, { path: ["Web app", "Shop API", "Azure SQL"] }, deck)).toThrow(/spoke-to-spoke route/)
})

it("asks for two spokes, each attached to the hub control", () => {
  const one = {
    elements: elements.filter(({ layer }) => layer !== "Back end"),
    links: links.filter(({ from }) => from !== "Azure Firewall"),
  }
  expect(() => block(name, one, deck)).toThrow(/three layers/)
  const detached = links.filter(({ to }) => to !== "Azure SQL")
  expect(() => block(name, { links: detached }, deck)).toThrow(/attach Data 10\.4\.0\.0\/16 to the hub/)
})

it("sends on-premises networks to hybrid-connectivity", () => {
  const site = elements.map((part) =>
    part.name === "Admin portal" ? { ...part, zone: "On-premises 10.9.0.0/16" } : part,
  )
  expect(() => block(name, { elements: site }, deck)).toThrow(/hybrid-connectivity/)
})
