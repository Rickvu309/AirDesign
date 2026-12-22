import { expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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
  const [internet, dmz, data] = ["Internet (untrusted)", "Edge (low trust)", "Data (high trust)"].map(named)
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

it("notes that threats read better in threat-model", () => {
  const spoofed = elements.map((part) =>
    part.name === "Customers" ? { ...part, does: "Spoofing risk from stolen sessions" } : part,
  )
  const drawn = notedDraw(name, { elements: spoofed })
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toEqual([
    { field: "elements", code: "block-form", note: expect.stringContaining("threat-model") },
  ])
})

const guarded = (zones: number, across: number, words = "Allows HTTPS in") => {
  const ranks = Array.from({ length: zones }, (_, at) => String(at + 1))
  return {
    path: [],
    zones: ranks.map((at) => ({ name: `Zone ${at}`, rank: `level ${at}` })),
    elements: ranks.flatMap((at) =>
      Array.from({ length: across }, (_, row) => ({
        name: row === 0 ? `Gate ${at}` : `App ${at}${String(row)}`,
        zone: `Zone ${at}`,
        type: row === 0 ? "Firewall" : "Service",
        technology: "Go",
        does: row === 0 ? words : "Does work",
      })),
    ),
    links: ranks.slice(1).map((at) => ({ from: `Gate ${String(Number(at) - 1)}`, to: `Gate ${at}`, over: "HTTPS" })),
  }
}

it("notes crowded zones and one-word rules, and refuses only what cannot fit", () => {
  expect(notedDraw(name, {}).notes).toEqual([])
  const crowded = notedDraw(name, guarded(3, 3))
  expect(crowded).toMatchObject({ refused: undefined, problems: [] })
  expect(crowded.notes.map(({ code }) => code)).toEqual(["block-count", "block-count"])
  const terse = notedDraw(name, { ...guarded(2, 1, "HTTPS"), denied: "Denied" })
  expect(terse).toMatchObject({ refused: undefined, problems: [] })
  expect(terse.notes.map(({ field }) => field)).toEqual(["elements", "denied"])
  expect(notedDraw(name, guarded(6, 1)).refused).toMatch(/^box: .*px of width/)
})
