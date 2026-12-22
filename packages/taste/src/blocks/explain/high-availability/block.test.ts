import { expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"
import { highAvailabilityPoster } from "./testing/poster-sample.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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

it("keeps each availability zone's cards inside its field with an inset", () => {
  const { named } = drawn(name, {}, deck.theme, deck.size)
  const inset = Number(variablesOf(deck.theme, deck.size)["part.boundary.zone.inset"])
  for (const [zone, card] of [
    ["eu-west-1a", "EC2 1a"],
    ["eu-west-1b", "EC2 1b"],
  ] as const) {
    const field = named(`${zone} zone field`)
    const box = named(card)
    expect(box.x - field.x).toBeGreaterThanOrEqual(inset)
    expect(box.y).toBeGreaterThanOrEqual(field.y)
    expect(box.y + box.h).toBeLessThanOrEqual(field.y + field.h)
  }
})

it("says once in the region heading which groups span the zones, with no frame crossing them", () => {
  const drawing = JSON.stringify(block(name, {}, deck))
  expect(drawing).toContain("Auto Scaling group and RDS Multi-AZ span both zones")
  expect(drawing).not.toContain('"name":"Auto Scaling group"')
  expect(drawing).not.toContain('"dash":"dash"},"strokes"')
})

it("marks the failed zone in its status tab and refuses a route through it", () => {
  const drawing = JSON.stringify(block(name, {}, deck))
  expect(drawing).toContain("eu-west-1a is offline")
  expect(drawing).toContain("lucide/circle-x")
  expect(drawing).toContain("eu-west-1b serves traffic")
  expect(() => block(name, { path: ["Checkout ALB", "EC2 1a"] }, deck)).toThrow(/surviving route.*eu-west-1a/)
  expect(() => block(name, { lost: "" }, deck)).toThrow(/name the failed zone/)
})

it("sends other jobs to the close blocks", () => {
  for (const [kind, better] of [
    ["Region", "multi-region-failover"],
    ["Cell", "cell-architecture"],
  ] as const) {
    const renamed = JSON.stringify(defaults(name))
      .replaceAll("eu-west-1a", `${kind} A`)
      .replaceAll("eu-west-1b", `${kind} B`)
    const drawn = notedDraw(name, JSON.parse(renamed) as object)
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toEqual([{ field: "zones", code: "block-form", note: expect.stringContaining(better) }])
  }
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

const mirrored = (roles: number, count: number, size: string) => {
  const zones = Array.from({ length: count }, (_, at) => `az-${String(at + 1)}`)
  const ranks = Array.from({ length: roles }, (_, at) => at + 1)
  const part = (name: string, layer: string, zone = "", does = "Does work") => ({
    name,
    layer,
    zone,
    does,
    type: "Service",
    technology: "Go",
  })
  const at = (rank: number, zone: string) => `R${String(rank)} ${zone}`
  return {
    size,
    zones,
    lost: "az-1",
    elements: [
      part("Balancer", "Entry", "", ""),
      ...zones.flatMap((zone) => ranks.map((rank) => part(at(rank, zone), `Tier ${String(rank)}`, zone))),
    ],
    links: zones.flatMap((zone) =>
      ranks.map((rank) => ({
        from: rank === 1 ? "Balancer" : at(rank - 1, zone),
        to: at(rank, zone),
        says: "Calls it",
        over: "TCP",
      })),
    ),
    path: ["Balancer", ...ranks.map((rank) => at(rank, "az-2"))],
  }
}

it("notes more zones and tiers than read well, and refuses only what cannot fit", () => {
  expect(notedDraw(name, {}).notes).toEqual([])
  const slide = notedDraw(name, mirrored(2, 3, "slide"))
  expect(slide).toMatchObject({ refused: undefined, problems: [] })
  expect(slide.notes.map(({ field }) => field)).toEqual(["zones", "elements"])
  const poster = notedDraw(name, mirrored(4, 2, "poster"))
  expect(poster).toMatchObject({ refused: undefined, problems: [] })
  expect(poster.notes.map(({ code }) => code)).toEqual(["block-count", "block-count", "block-form"])
  expect(notedDraw(name, mirrored(2, 4, "poster")).refused).toMatch(/px of height/)
  expect(notedDraw(name, { ...highAvailabilityPoster, size: "slide" }).refused).toMatch(/^box: .*px of width/)
})
