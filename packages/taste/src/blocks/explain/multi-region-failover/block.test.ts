import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"

const name = "multi-region-failover"
const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
const defaults = Object.fromEntries(
  Object.entries(blockOf(name)!.props).map(([key, { default: value }]) => [key, value]),
)
const links = defaults.links as readonly { readonly from: string; readonly to: string; readonly over: string }[]
const looks = formats.flatMap(({ name, size }) =>
  styles.map(({ id, theme }) => [`${name}/${id}`, theme, size] as const),
)

it.each(looks)("draws the default at its minimum box and in the full body on %s", (_, theme, size) => {
  const variables = variablesOf(theme, size)
  const smallest = {
    w: Number(variables["sizing.multiRegionFailover.minimum.w"]),
    h: Number(variables["sizing.multiRegionFailover.minimum.h"]),
  }
  for (const room of [smallest, {}]) expect(drawn(name, {}, theme, size, room).problems).toEqual([])
})

it("stacks the lost region over the standby and runs the failover route straight across", () => {
  const { named } = drawn(name, {}, deck.theme, deck.size)
  const middle = (layer: string) => named(layer).y + named(layer).h / 2
  const east = named("East US 2")
  const west = named("West US 2")
  expect(east.x).toBe(west.x)
  expect(east.y + east.h).toBeLessThan(west.y)
  expect(middle("Shop West tile")).toBe(middle("Front Door tile"))
  expect(middle("Azure SQL West tile")).toBe(middle("Front Door tile"))
  expect(named("Front Door").x + named("Front Door").w).toBeLessThan(west.x)
  expect(named("Azure SQL East tile").x).toBe(named("Azure SQL West tile").x)
})

it("asks for the trigger and both objectives with units", () => {
  expect(() => block(name, { trigger: "" }, deck)).toThrow(/what starts the failover/)
  expect(() => block(name, { rpo: "" }, deck)).toThrow(/recovery point objective as a duration with units/)
  expect(() => block(name, { rto: "fast" }, deck)).toThrow(/recovery time objective as a duration with units/)
})

it("asks for replication from the primary to the standby", () => {
  const forward = links.filter(({ from }) => from !== "Azure SQL East")
  expect(() => block(name, { links: forward }, deck)).toThrow(/replication link from the primary store/)
  const backward = [...forward, { from: "Azure SQL West", to: "Azure SQL East", says: "Copies writes", over: "async" }]
  expect(() => block(name, { links: backward }, deck)).toThrow(/replication link from the primary store/)
})

it("keeps the failover route out of the primary region", () => {
  expect(() => block(name, { path: ["Front Door", "Shop East"] }, deck)).toThrow(/failover route.*West US 2/)
})

it("sends zones in one region to high-availability", () => {
  expect(() => block(name, { primary: "eu-west-1a", standby: "eu-west-1b" }, deck)).toThrow(/high-availability/)
})

it("keeps the steady-state copy solid and names both regions' roles in their tabs", () => {
  const { named } = drawn(name, {}, deck.theme, deck.size)
  expect(named("East US 2 tab")).toBeDefined()
  const tree = block(name, {}, deck)
  const nodes = [...doom.doomFromTree({ ...deck, slides: [{ children: [tree] }] }).doom.nodes.values()]
  const byName = (wanted: string) => nodes.find((node) => doom.propOf(node, "name") === wanted)
  const copy = nodes.find((node) => doom.propOf(node, "name")?.startsWith("Link Azure SQL East to Azure SQL West"))!
  expect(doom.propOf(copy, "stroke")?.dash).toBe("solid")
  const failed = nodes.find((node) => doom.propOf(node, "name")?.startsWith("Link Front Door to Shop East"))!
  expect(doom.propOf(failed, "stroke")?.dash).toBe("dash")
  expect(doom.propOf(byName("East US 2 heading")!, "text")?.chars).toBe(
    "East US 2 primary offline after 3 failed probes",
  )
})
