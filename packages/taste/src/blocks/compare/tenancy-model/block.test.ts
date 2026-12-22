import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { tenancyOf } from "./block.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"
import { pastLimit } from "../../../testing/past-limit.js"

const name = "tenancy-model"
const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
const defaults = Object.fromEntries(
  Object.entries(blockOf(name)!.props).map(([key, { default: value }]) => [key, value]),
)
type Resource = {
  readonly name: string
  readonly layer: string
  readonly type: string
  readonly technology: string
  readonly tenants?: string
}
const elements = defaults.elements as readonly Resource[]
const looks = formats.flatMap(({ name, size }) =>
  styles.map(({ id, theme }) => [`${name}/${id}`, theme, size] as const),
)
const two = {
  elements: elements
    .filter(({ name }) => name !== "Cobalt")
    .map((part) =>
      part.name === "Shop app"
        ? { ...part, tenants: "Acme, Birch" }
        : part.name === "Shared orders"
          ? { ...part, name: "Acme orders", tenants: "Acme" }
          : part.name === "Cobalt orders"
            ? { ...part, name: "Birch orders", tenants: "Birch" }
            : part,
    ),
  links: [
    { from: "Acme", to: "Shop app", over: "HTTPS" },
    { from: "Birch", to: "Shop app", over: "HTTPS" },
    { from: "Shop app", to: "Acme orders", over: "PostgreSQL" },
    { from: "Shop app", to: "Birch orders", over: "PostgreSQL" },
  ],
}

it.each(looks)(
  "draws three tenants and two tenants at the minimum box and in the full body on %s",
  (_, theme, size) => {
    const variables = variablesOf(theme, size)
    const smallest = {
      w: Number(variables["sizing.tenancyModel.minimum.w"]),
      h: Number(variables["sizing.tenancyModel.minimum.h"]),
    }
    for (const props of [{}, two])
      for (const room of [smallest, {}]) expect(drawn(name, props, theme, size, room).problems).toEqual([])
  },
)

it("marks each tier pooled, siloed or bridged from the tenants each resource serves", () => {
  const { parts, pools } = tenancyOf(elements)
  expect([...new Set(parts.map(({ layer }) => layer))]).toEqual([
    "Tenants",
    "App tier (pooled)",
    "Storage tier (bridged)",
  ])
  expect(pools).toEqual(["App tier (pooled)", "Acme, Birch", "Cobalt only"])
  const siloed = elements.map((part) =>
    part.name === "Shop app"
      ? part
      : part.tenants
        ? { ...part, tenants: part.name.startsWith("Cobalt") ? "Cobalt" : "Acme" }
        : part,
  )
  expect(() => tenancyOf(siloed)).toThrow(/Birch uses 0 parts in Storage tier/)
})

it("asks for the tenants of every resource", () => {
  const unmarked = elements.map(({ tenants: _, ...part }) => part)
  expect(() => block(name, { elements: unmarked }, deck)).toThrow(/needs its tenants/)
  const unknown = elements.map((part) => (part.name === "Cobalt orders" ? { ...part, tenants: "Delta" } : part))
  expect(() => block(name, { elements: unknown }, deck)).toThrow(/Delta, which is no tenant/)
})

it("notes cells for cell-architecture and duties for shared-responsibility, and draws them", () => {
  const cells = elements.map((part) => (part.name === "Shop app" ? { ...part, layer: "Cell tier" } : part))
  expect(pastLimit(name, { elements: cells })).toEqual({
    notes: [expect.stringMatching(/^elements block-form: Cell tier names a cell.*use cell-architecture/)],
    problems: [],
  })
  const duty = elements.map((part) => (part.name === "Shop app" ? { ...part, type: "Customer duties" } : part))
  expect(pastLimit(name, { elements: duty })).toEqual({
    notes: [expect.stringMatching(/^elements block-form: Customer duties names duties.*use shared-responsibility/)],
    problems: [],
  })
})

it.each(looks)("draws no brackets in any card, link or key text on %s", (_, theme, size) => {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block(name, {}, { theme, size })] }] })
  const words = [...grown.doom.nodes.values()].map((node) => doom.propOf(node, "text")?.chars ?? "")
  expect(words.filter((each) => /[[\]]/u.test(each))).toEqual([])
})

it("notes a fourth layer and draws it", () => {
  const part = (name: string, layer: string, tenants?: string) => ({
    name,
    layer,
    type: "Service",
    technology: "",
    ...(tenants === undefined ? {} : { tenants }),
  })
  const link = (from: string, to: string) => ({ from, to, over: "HTTPS" })
  const tenants = [part("Acme", "Tenants"), part("Birch", "Tenants")]
  const app = part("Shop app", "App tier", "Acme, Birch")
  const calls = [link("Acme", "Shop app"), link("Birch", "Shop app"), link("Shop app", "Orders")]
  const orders = part("Orders", "Storage tier", "Acme, Birch")
  const drawnWith = (elements: readonly object[], links = calls) => pastLimit(name, { elements, links, path: [] })
  expect(drawnWith([...tenants, app, orders])).toEqual({ notes: [], problems: [] })
  expect(
    drawnWith(
      [...tenants, part("Edge", "Web tier", "Acme, Birch"), app, orders],
      [link("Acme", "Edge"), link("Birch", "Edge"), link("Edge", "Shop app"), link("Shop app", "Orders")],
    ),
  ).toEqual({ notes: [expect.stringMatching(/^elements block-count: 4 layers are more than the 3/)], problems: [] })
})
