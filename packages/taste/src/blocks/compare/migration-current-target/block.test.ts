import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { type Appearance, pairingOf } from "./block.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"
import { pastLimit } from "../../../testing/past-limit.js"

const name = "migration-current-target"
const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
const defaults = Object.fromEntries(
  Object.entries(blockOf(name)!.props).map(([key, { default: value }]) => [key, value]),
)
const current = defaults.current as readonly Appearance[]
const target = defaults.target as readonly Appearance[]
const zones = defaults.zones as readonly string[]
const looks = formats.flatMap(({ name, size }) =>
  styles.map(({ id, theme }) => [`${name}/${id}`, theme, size] as const),
)
const part = (id: string, zone: string, name: string, technology: string, status: string): Appearance => ({
  id,
  zone,
  name,
  type: "Service",
  technology,
  status,
})
const two = {
  zones: ["Services", "Data"],
  current: [
    part("1", "Services", "Order service", "Spring", "Kept"),
    part("2", "Data", "Orders", "Oracle", "Replaced"),
  ],
  target: [
    part("1", "Services", "Order service", "Spring", "Kept"),
    part("2", "Data", "Orders", "Azure SQL", "Replaced"),
  ],
}
const four = {
  zones: [...zones, "Reports"],
  current: [...current, part("5", "Reports", "Sales report", "Crystal Reports", "Replaced")],
  target: [...target, part("5", "Reports", "Sales report", "Power BI", "Replaced")],
}

it.each(looks)("draws the sample and two parts at the minimum box and in the full body on %s", (_, theme, size) => {
  const variables = variablesOf(theme, size)
  const smallest = {
    w: Number(variables["sizing.migrationCurrentTarget.minimum.w"]),
    h: Number(variables["sizing.migrationCurrentTarget.minimum.h"]),
  }
  for (const props of [{}, two])
    for (const room of [smallest, {}]) expect(drawn(name, props, theme, size, room).problems).toEqual([])
})

it.each(looks.filter(([look]) => look.startsWith("wide")))(
  "draws four zones on a wide slide on %s",
  (_, theme, size) => {
    expect(drawn(name, four, theme, size, {}).problems).toEqual([])
  },
)

it("refuses four zones on a 4:3 slide", () => {
  const standard = formats.find(({ name }) => name === "standard")!.size
  expect(() => block(name, four, { ...deck, size: standard })).toThrow()
})

it("shows each part's ID and mark, with a kept part under one name in both panels", () => {
  const { parts, used } = pairingOf(zones, { Current: current, Target: target })
  const kept = parts.filter(({ does }) => does === "ID 3: Kept")
  expect(kept.map(({ text, zone }) => [text, zone])).toEqual([
    ["Order database", "Current"],
    ["Order database", "Target"],
  ])
  expect(used).toEqual(["Kept", "Replaced", "Added", "Removed"])
})

it("checks each mark against what changed", () => {
  const moved = target.map((each) => (each.id === "3" ? { ...each, zone: "Services" } : each))
  expect(() => pairingOf(zones, { Current: current, Target: moved })).toThrow(/mark it Moved/)
  const renamed = target.map((each) => (each.id === "3" ? { ...each, technology: "Azure SQL" } : each))
  expect(() => pairingOf(zones, { Current: current, Target: renamed })).toThrow(/mark it Replaced/)
  const added = current.map((each) => (each.id === "2" ? { ...each, status: "Added" } : each))
  expect(() => pairingOf(zones, { Current: added, Target: target })).toThrow(/belongs only in target/)
  const lonely = target.filter(({ id }) => id !== "1")
  expect(() => pairingOf(zones, { Current: current, Target: lonely })).toThrow(/appears in one panel only/)
  const unknown = current.map((each) => (each.id === "1" ? { ...each, status: "Retired" } : each))
  expect(() => pairingOf(zones, { Current: unknown, Target: target })).toThrow(/no change mark/)
})

it("takes Moved and Replaced together when a part changes zone and service", () => {
  const before = [
    part("1", "Data", "Pricing rules", "PostgreSQL", "Moved, replaced"),
    part("2", "Services", "Order service", "Spring", "Kept"),
  ]
  const after = [
    part("1", "Services", "Pricing rules", "Azure Functions", "Moved and replaced"),
    part("2", "Data", "Order service", "Spring", "Kept"),
  ]
  expect(() => pairingOf(["Services", "Data"], { Current: before, Target: after })).toThrow(/2 changes zone/)
  const fixed = after.map((each) => (each.id === "2" ? { ...each, zone: "Services" } : { ...each, zone: "Data" }))
  expect(() => pairingOf(["Services", "Data"], { Current: before, Target: fixed })).toThrow(/1 stays in Data/)
})

it("refuses views without a part mapping and a long ID, and notes the move itself and draws it", () => {
  const strangers = {
    current: current.map((each) => ({ ...each, id: `C${each.id}`, status: "Removed" })),
    target: target.map((each) => ({ ...each, status: "Added" })),
  }
  expect(() => block(name, strangers, deck)).toThrow(/use before-and-after/)
  const cutover = target.map((each) => (each.id === "4" ? { ...each, type: "Cutover job" } : each))
  expect(pastLimit(name, { target: cutover })).toEqual({
    notes: [expect.stringMatching(/^current block-form: Cutover job reads as part of the move.*use migration-flow/)],
    problems: [],
  })
  const long = current.map((each) => (each.id === "3" ? { ...each, id: "orders-db" } : each))
  expect(() => block(name, { current: long }, deck)).toThrow(/short stable ID of up to 4 characters/)
})

it.each(looks)("draws no brackets in any card or key text on %s", (_, theme, size) => {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block(name, {}, { theme, size })] }] })
  const words = [...grown.doom.nodes.values()].map((node) => doom.propOf(node, "text")?.chars ?? "")
  expect(words.filter((each) => /[[\]]/u.test(each))).toEqual([])
})
