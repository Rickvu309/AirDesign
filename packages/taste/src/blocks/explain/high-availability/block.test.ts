import { expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"

const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
const defaults = (name: string) =>
  Object.fromEntries(Object.entries(blockOf(name)!.props).map(([key, { default: value }]) => [key, value]))

const looks = formats.flatMap(({ name, size }) =>
  styles.map(({ id, theme }) => [`${name}/${id}`, theme, size] as const),
)
const name = "high-availability"

it.each(looks)("draws the default at its minimum box and in the full body on %s", (_, theme, size) => {
  const variables = variablesOf(theme, size)
  const smallest = {
    w: Number(variables["sizing.highAvailability.minimum.w"]),
    h: Number(variables["sizing.highAvailability.minimum.h"]),
  }
  for (const room of [smallest, {}]) expect(drawn(name, {}, theme, size, room).problems).toEqual([])
})

it("keeps a zone inset between each availability zone and its cards", () => {
  const { named } = drawn(name, {}, deck.theme, deck.size)
  const inset = Number(variablesOf(deck.theme, deck.size)["part.boundary.zone.inset"])
  for (const [zone, card] of [
    ["eu-west-1a (lost)", "EC2 1a"],
    ["eu-west-1b", "EC2 1b"],
  ] as const)
    expect(named(card).x - named(zone).x).toBeGreaterThanOrEqual(inset)
})

it("draws the serving group as a dashed frame that both availability zones cross", () => {
  const { named } = drawn(name, {}, deck.theme, deck.size)
  const group = named("Auto Scaling group")
  const inset = Number(variablesOf(deck.theme, deck.size)["part.boundary.zone.inset"])
  for (const zone of ["eu-west-1a (lost)", "eu-west-1b"]) {
    const band = named(zone)
    expect(band.x).toBeLessThan(group.x + group.w)
    expect(band.x + band.w).toBeGreaterThan(group.x + group.w)
    expect(group.y).toBeLessThan(band.y)
    expect(group.y + group.h).toBeGreaterThan(band.y)
    for (const [one, two] of [
      [band.x, group.x],
      [band.y + band.h, group.y + group.h],
    ] as const)
      expect(Math.abs(one - two)).toBeGreaterThanOrEqual(inset)
  }
})

it("marks the failed zone in its name and refuses a route through it", () => {
  const { named } = drawn(name, {}, deck.theme, deck.size)
  expect(named("eu-west-1a (lost)")).toBeDefined()
  expect(() => block(name, { path: ["Checkout ALB", "EC2 1a"] }, deck)).toThrow(/surviving route.*eu-west-1a/)
  expect(() => block(name, { lost: "" }, deck)).toThrow(/name the failed zone/)
})

it("sends other jobs to the close blocks", () => {
  expect(() => block(name, { zones: ["Region A", "Region B"] }, deck)).toThrow(/multi-region-failover/)
  expect(() => block(name, { zones: ["Cell 1", "Cell 2"] }, deck)).toThrow(/cell-architecture/)
  const unpaired = (defaults(name).elements as readonly { readonly name: string }[]).filter(
    ({ name }) => name !== "New primary",
  )
  expect(() =>
    block(name, { elements: unpaired, links: (defaults(name).links as readonly object[]).slice(0, 3) }, deck),
  ).toThrow(/RDS Multi-AZ needs one part in eu-west-1b.*architecture/)
})

it("asks for a load balancer that reaches every zone", () => {
  const links = (defaults(name).links as readonly { readonly to: string }[]).filter(({ to }) => to !== "EC2 1a")
  expect(() => block(name, { links }, deck)).toThrow(/load balancer.*eu-west-1a/)
})
