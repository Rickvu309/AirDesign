import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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

it("notes that zones in one region read better in high-availability", () => {
  const zoned = JSON.parse(
    JSON.stringify(defaults).replaceAll("East US 2", "eu-west-1a").replaceAll("West US 2", "eu-west-1b"),
  ) as object
  const drawn = notedDraw(name, zoned)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toEqual([
    { field: "primary", code: "block-form", note: expect.stringContaining("high-availability") },
  ])
})

const tiered = (tiers: number, size: string) => {
  const ranks = Array.from({ length: tiers }, (_, at) => at + 1)
  const part = (name: string, layer: string, zone = "", does = "Does work") => ({
    name,
    layer,
    zone,
    does,
    type: "Service",
    technology: "Go",
  })
  return {
    size,
    primary: "East",
    standby: "West",
    elements: [
      part("DNS", "Edge", "", ""),
      ...["East", "West"].flatMap((zone) =>
        ranks.map((at) => part(`T${String(at)} ${zone}`, `Tier ${String(at)}`, zone)),
      ),
    ],
    links: [
      ...["East", "West"].flatMap((zone) =>
        ranks.map((at) => ({
          from: at === 1 ? "DNS" : `T${String(at - 1)} ${zone}`,
          to: `T${String(at)} ${zone}`,
          says: "Calls it",
          over: "TCP",
        })),
      ),
      { from: `T${String(tiers)} East`, to: `T${String(tiers)} West`, says: "Copies rows", over: "TCP" },
    ],
    path: ["DNS", ...ranks.map((at) => `T${String(at)} West`)],
  }
}

it("notes more tiers than a slide or poster reads well with, and refuses only a box too small", () => {
  expect(notedDraw(name, {}).notes).toEqual([])
  const slide = notedDraw(name, tiered(3, "slide"))
  expect(slide).toMatchObject({ refused: undefined, problems: [] })
  expect(slide.notes.map(({ field }) => field)).toEqual(["elements", "path", "elements"])
  const poster = notedDraw(name, tiered(4, "poster"))
  expect(poster).toMatchObject({ refused: undefined, problems: [] })
  expect(poster.notes.map(({ code }) => code)).toEqual(["block-count", "block-form", "block-count"])
  expect(notedDraw(name, tiered(5, "slide")).refused).toMatch(/^box\.w: .*px wide/)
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
