import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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

const lineOf = (from: string, to: string) => {
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, {}, deck)] }] })
  const node = [...grown.doom.nodes.values()].find((each) => doom.propOf(each, "name") === `${from} to ${to}`)!
  return {
    stroke: doom.propOf(node, "stroke") as { readonly dash: string; readonly weight: number },
    ink: (doom.propOf(node, "strokes") as readonly { readonly color: { readonly var: string } }[])[0]!.color.var,
  }
}

it("lights the request path and draws configuration and telemetry as solid quiet lines", () => {
  for (const [from, to] of [
    ["Platform team", "Envoy Gateway"],
    ["Envoy Gateway", "Envoy proxy"],
    ["Shop service", "Prometheus"],
  ] as const) {
    expect(lineOf(from, to).stroke.dash).toBe("solid")
    expect(lineOf(from, to).ink).toBe("text2")
  }
  for (const [from, to] of [
    ["Shoppers", "Envoy proxy"],
    ["Envoy proxy", "Shop service"],
  ] as const) {
    expect(lineOf(from, to).stroke.dash).toBe("solid")
    expect(lineOf(from, to).ink).toBe("accent1")
    expect(lineOf(from, to).stroke.weight).toBeGreaterThan(lineOf("Envoy Gateway", "Envoy proxy").stroke.weight)
  }
})

it("draws no key", () => {
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, {}, deck)] }] })
  expect([...grown.doom.nodes.values()].some((each) => doom.propOf(each, "name") === "Key")).toBe(false)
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

it("notes that sidecars and mesh policy read better in service-mesh", () => {
  const mesh = elements.map((part) => (part.name === "Envoy proxy" ? { ...part, type: "Sidecar proxy" } : part))
  const drawn = notedDraw(name, { elements: mesh })
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toEqual([
    { field: "elements", code: "block-form", note: expect.stringContaining("service-mesh") },
  ])
})

it.each(looks)("draws no brackets in any card, link or key text on %s", (_, theme, size) => {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block(name, {}, { theme, size })] }] })
  const words = [...grown.doom.nodes.values()].map((node) => doom.propOf(node, "text")?.chars ?? "")
  expect(words.filter((each) => /[[\]]/u.test(each))).toEqual([])
})

it("notes a crowded data plane and a link with no protocol, and refuses only what cannot fit", () => {
  expect(notedDraw(name, {}).notes).toEqual([])
  const extra = { ...elements.at(-1)!, name: "Cart service" }
  const crowded = notedDraw(name, {
    elements: [...elements, extra],
    traffic: [...traffic, { ...traffic[1]!, to: extra.name }],
  })
  expect(crowded.notes[0]).toMatchObject({ field: "elements", note: expect.stringContaining("7 parts") })
  expect(crowded.refused).toMatch(/^box: .*px of height/)
  const silent = notedDraw(name, { configuration: configuration.map((link) => ({ ...link, over: "" })) })
  expect(silent).toMatchObject({ refused: undefined, problems: [] })
  expect(silent.notes[0]).toMatchObject({ field: "links", code: "block-form" })
})
