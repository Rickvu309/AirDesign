import { expect, it } from "vitest"

import { block, blockOf, formats, styles } from "./index.js"
import { drawnBlock as drawn } from "./testing/drawn-block.js"
import { variablesOf } from "./variables.js"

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

it("draws replication as a straight line from the primary store down to the standby store", () => {
  const { named } = drawn(name, {}, deck.theme, deck.size)
  const primary = named("Azure SQL East")
  const standby = named("Azure SQL West")
  expect(primary.x).toBe(standby.x)
  expect(primary.y).toBeLessThan(standby.y)
  expect(named("East US 2 · active until 3 failed probes").y).toBeLessThan(named("West US 2 · passive standby").y)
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
  expect(() => block(name, { path: ["Front Door", "Kubernetes East"] }, deck)).toThrow(/failover route.*West US 2/)
})

it("sends zones in one region to high-availability", () => {
  expect(() => block(name, { primary: "eu-west-1a", standby: "eu-west-1b" }, deck)).toThrow(/high-availability/)
})
