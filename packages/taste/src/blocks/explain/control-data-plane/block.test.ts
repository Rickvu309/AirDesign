import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"

const name = "control-data-plane"
const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
const defaults = Object.fromEntries(
  Object.entries(blockOf(name)!.props).map(([key, { default: value }]) => [key, value]),
)
type Part = { readonly name: string; readonly layer: string; readonly zone: string; readonly type: string }
type Link = { readonly from: string; readonly to: string; readonly over: string; readonly says?: string }
const elements = defaults.elements as readonly Part[]
const configuration = defaults.configuration as readonly Link[]
const traffic = defaults.traffic as readonly Link[]
const looks = formats.flatMap(({ name, size }) =>
  styles.map(({ id, theme }) => [`${name}/${id}`, theme, size] as const),
)

it.each(looks)("draws the two planes at the minimum box and in the full body on %s", (_, theme, size) => {
  const variables = variablesOf(theme, size)
  const smallest = {
    w: Number(variables["sizing.controlDataPlane.minimum.w"]),
    h: Number(variables["sizing.controlDataPlane.minimum.h"]),
  }
  for (const room of [smallest, {}]) expect(drawn(name, {}, theme, size, room).problems).toEqual([])
})

it("stacks the control plane above the data plane and keeps each person level with their plane", () => {
  const { named } = drawn(name, {}, deck.theme, deck.size)
  const middle = (part: string) => named(part).y + named(part).h / 2
  expect(named("Control plane").y).toBeLessThan(named("Data plane").y)
  expect(middle("Platform team")).toBeCloseTo(middle("Envoy Gateway"), 0)
  expect(middle("Shoppers")).toBeCloseTo(middle("Envoy proxy"), 0)
})

const strokeOf = (from: string, to: string) => {
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, {}, deck)] }] })
  const node = [...grown.doom.nodes.values()].find((each) => doom.propOf(each, "name") === `${from} to ${to}`)!
  return doom.propOf(node, "stroke") as { readonly dash: string; readonly weight: number }
}

it("draws configuration dashed, telemetry dotted and requests heavier than both", () => {
  expect(strokeOf("Platform team", "Envoy Gateway").dash).toBe("dash")
  expect(strokeOf("Envoy Gateway", "Envoy proxy").dash).toBe("dash")
  expect(strokeOf("Shop service", "Prometheus").dash).toBe("dot")
  expect(strokeOf("Envoy proxy", "Shop service").dash).toBe("solid")
  expect(strokeOf("Envoy proxy", "Shop service").weight).toBeGreaterThan(
    strokeOf("Envoy Gateway", "Envoy proxy").weight,
  )
  expect(strokeOf("Shoppers", "Envoy proxy").dash).toBe("solid")
})

it("asks for a reconciliation link down and sends ordinary links to architecture", () => {
  const ordinary = configuration.filter(({ from }) => from !== "Envoy Gateway")
  expect(() =>
    block(name, { configuration: [...ordinary, ...ordinary.map((link) => ({ ...link, from: "Shoppers" }))] }, deck),
  ).toThrow(/reconciliation link.*use architecture/)
})

it("asks for parts in both planes", () => {
  const flat = elements.map((part) => ({ ...part, zone: "Data plane" }))
  expect(() => block(name, { elements: flat }, deck)).toThrow(/both planes/)
})

it("asks for telemetry up and keeps requests out of the control plane", () => {
  expect(() => block(name, { telemetry: [{ from: "Envoy Gateway", to: "Prometheus", over: "HTTP" }] }, deck)).toThrow(
    /telemetry or status link/,
  )
  expect(() =>
    block(name, { traffic: [...traffic, { from: "Shop service", to: "Prometheus", over: "HTTP" }] }, deck),
  ).toThrow(/keep requests in Data plane/)
})

it("sends sidecars and mesh policy to service-mesh", () => {
  const mesh = elements.map((part) => (part.name === "Envoy proxy" ? { ...part, type: "Sidecar proxy" } : part))
  expect(() => block(name, { elements: mesh }, deck)).toThrow(/use service-mesh/)
})

it.each(looks)("draws no brackets in any card, link or key text on %s", (_, theme, size) => {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block(name, {}, { theme, size })] }] })
  const words = [...grown.doom.nodes.values()].map((node) => doom.propOf(node, "text")?.chars ?? "")
  expect(words.filter((each) => /[[\]]/u.test(each))).toEqual([])
})

it("explains every dashed mark once in the key and spells out the protocols", () => {
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, {}, deck)] }] })
  const words = [...grown.doom.nodes.values()].map((node) => doom.propOf(node, "text")?.chars ?? "")
  const key = (word: string) => words.filter((each) => each.includes(word))
  expect(key("Dashed: configuration")).toHaveLength(1)
  expect(key("Dashed frame: plane")).toHaveLength(1)
  expect(key("new routes")).toEqual([])
  expect(key("Desired-state")).toEqual([])
  expect(key("Hypertext")).toEqual([])
  expect(key("HTTP, HTTPS, HTTP/2: web protocols")).toHaveLength(1)
})
