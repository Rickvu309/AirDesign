import { expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"

const name = "trust-zones"
const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
const defaults = Object.fromEntries(
  Object.entries(blockOf(name)!.props).map(([key, { default: value }]) => [key, value]),
)
type Element = { readonly name: string; readonly zone: string; readonly type: string; readonly does: string }
const elements = defaults.elements as readonly Element[]
const links = defaults.links as readonly { readonly from: string; readonly to: string; readonly over: string }[]
const zones = defaults.zones as readonly { readonly name: string; readonly rank: string }[]
const looks = formats.flatMap(({ name, size }) =>
  styles.map(({ id, theme }) => [`${name}/${id}`, theme, size] as const),
)
const two = {
  zones: zones.slice(0, 2),
  elements: elements.filter(({ zone }) => zone !== "Data"),
  links: links.slice(0, 2),
}

it.each(looks)("draws three zones and two zones at the minimum box and in the full body on %s", (_, theme, size) => {
  const variables = variablesOf(theme, size)
  const smallest = {
    w: Number(variables["sizing.trustZones.minimum.w"]),
    h: Number(variables["sizing.trustZones.minimum.h"]),
  }
  for (const props of [{}, two])
    for (const room of [smallest, {}]) expect(drawn(name, props, theme, size, room).problems).toEqual([])
})

it("ranks the zones from left to right and names each rank", () => {
  const { named } = drawn(name, {}, deck.theme, deck.size)
  const [internet, dmz, data] = ["Internet (untrusted)", "Edge (low trust)", "Data (restricted)"].map(named)
  expect(internet!.x).toBeLessThan(dmz!.x)
  expect(dmz!.x).toBeLessThan(data!.x)
})

it("asks for a trust rank on every zone and sends unranked zones to architecture", () => {
  const unranked = zones.map((zone) => (zone.name === "Edge" ? { ...zone, rank: "" } : zone))
  expect(() => block(name, { zones: unranked }, deck)).toThrow(/trust rank.*use architecture/)
})

it("asks for a gate at each crossing and the traffic it allows", () => {
  const open = elements.map((part) => (part.name === "Azure Private Link" ? { ...part, type: "Service" } : part))
  expect(() => block(name, { elements: open }, deck)).toThrow(
    /Azure Virtual Machines to Azure Private Link crosses into Data with no gate/,
  )
  const silent = elements.map((part) => (part.name === "Application Gateway" ? { ...part, does: "" } : part))
  expect(() => block(name, { elements: silent }, deck)).toThrow(/"Application Gateway" guards a crossing/)
  expect(() => block(name, { denied: "" }, deck)).toThrow(/all other traffic/)
})

it("sends threats to threat-model", () => {
  const spoofed = elements.map((part) =>
    part.name === "Customers" ? { ...part, does: "Spoofing risk from stolen sessions" } : part,
  )
  expect(() => block(name, { elements: spoofed }, deck)).toThrow(/threat-model/)
})
