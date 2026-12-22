import {
  pastMost,
  advise,
  BlockPropertyError,
  type Item,
  items,
  keysOf,
  text,
  counts,
  quote,
} from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 3, most: 8 })

type Spoke = Item<"name", "detail">

const box = (size: `{${string}}`) =>
  ({ x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false }) as const

function anchor(key: string, radius: number, left: boolean, row: number, rows: number): LayoutFrame {
  const angle = Math.atan((2 * row + 1 - rows) / rows)
  const x = radius + (left ? -1 : 1) * radius * Math.cos(angle)
  const y = radius + radius * Math.sin(angle)
  return {
    type: "frame",
    name: `Hub port: ${key}`,
    props: {
      absolute: true,
      box: { x, y, w: 0, h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed" },
    },
    children: [],
  }
}

function spoke(kit: Kit, { name, detail = "" }: Spoke, key: string, rank: number, crowded: boolean): Child {
  return kit.part(
    "node",
    {
      name: `Item: ${key}`,
      text: name,
      ...(detail.trim() === "" ? {} : { does: detail }),
      size: "detail",
      inset: "compact",
    },
    {
      box: { ...box("{sizing.hub.item}"), h: 0 },
      sizing: { w: "fixed", h: "hug", minH: crowded ? "{sizing.step.small}" : "{sizing.step}" },
      graph: { rank },
    },
  )
}

export const hubAndSpoke = defineBlock({
  name: "hub-and-spoke",
  evidence: ["A system and the people or systems outside it"],
  purpose: "Show one thing that serves or connects many.",
  guidance:
    "Name in hub what the items share, not one of the items. Give three to eight items of one kind, each a name and an optional detail of one or two lines; they carry no order, so no numbers. When the items follow each other use a cycle, and when they link to each other use a stakeholder map.",
  layout: "graph",
  minimum: { w: "{sizing.hubAndSpoke.minimum.w}" },
  props: {
    hub: text("Customer data platform"),
    detail: text("One record for every customer"),
    items: items(
      ["name"],
      [
        { name: "Marketing", detail: "Targets offers by past buys" },
        { name: "Sales", detail: "Sees every open quote" },
        { name: "Service", detail: "Resolves cases faster" },
        { name: "Finance", detail: "Bills one account each" },
        { name: "Stores", detail: "Spots members at the till" },
        { name: "Logistics", detail: "Ships to verified sites" },
      ],
      { min: rules.fewest, max: rules.most, deferMax: true, least: 2 },
      ["detail"],
      "With two items, compare them side by side; past eight, group them under three to five named groups or use a list",
    ),
  },
  variants: [],
  build: ({ hub, detail, items: given }, kit) => {
    if (hub.trim() === "") throw new BlockPropertyError("hub", "hub-and-spoke: name what the items share in the hub")
    const named = given.map(({ name }) => name.trim())
    named.forEach((name, at) => {
      if (name === "") throw new BlockPropertyError("items", "hub-and-spoke: name every item")
      if (named.indexOf(name) !== at)
        throw new BlockPropertyError("items", `hub-and-spoke: two items are named ${quote(name)}; name each item once`)
    })
    if (given.length < rules.fewest)
      advise(
        "items",
        "block-count",
        `two items are fewer than the ${String(rules.fewest)} or more a hub reads well with. Compare them side by side.`,
      )
    pastMost("items", given.length, rules.most, {
      things: "items",
      reads: "a hub",
      fix: "Group them under three to five named groups, or use a list.",
    })
    const keys = keysOf(named)
    const crowded = given.length > rules.most
    const left = Math.ceil(given.length / 2)
    const radius = kit.number("{sizing.hub}") / 2
    const sides = given.map((_, at) => (at < left ? 0 : 2))
    return rowFrame(
      "Hub and spoke",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, align: "center-center" },
      [
        {
          type: "frame",
          name: "Spokes",
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: {
              mode: "graph",
              direction: "right",
              arrange: "ranks",
              ranks: ["hug", "hug", "hug"],
              rankGap: "{space.350}",
              gap: crowded ? "{space.100}" : "{gap.group}",
              padding: noPadding,
            },
          },
          children: [
            ...given.flatMap((item, at) => (sides[at] === 0 ? [spoke(kit, item, keys[at]!, 0, crowded)] : [])),
            kit.part(
              "set",
              { name: "Hub" },
              {
                box: box("{sizing.hub}"),
                sizing: { w: "fixed", h: "fixed" },
                graph: { rank: 1 },
                layout: { mode: "row", gap: 0, padding: noPadding, align: "center-center" },
                children: [
                  ...keys.map((key, at) =>
                    at < left
                      ? anchor(key, radius, true, at, left)
                      : anchor(key, radius, false, at - left, given.length - left),
                  ),
                  columnFrame(
                    "Hub words",
                    {
                      sizing: { w: "fill", h: "hug" },
                      gap: "{space.100}",
                      padding: { t: 0, r: "{space.900}", b: 0, l: "{space.900}" },
                      align: "center-center",
                    },
                    [
                      kit.part("label", { name: "Hub name", text: `**${hub.trim()}**`, align: "center" }),
                      ...(detail.trim() === ""
                        ? []
                        : [kit.part("label", { name: "Hub detail", text: detail, size: "caption", align: "center" })]),
                    ],
                  ),
                ],
              },
            ),
            ...given.flatMap((item, at) => (sides[at] === 2 ? [spoke(kit, item, keys[at]!, 2, crowded)] : [])),
            ...given.map((_, at) =>
              kit.part("connector", {
                weight: "thin",
                name: `Spoke: ${keys[at]!}`,
                from: `Hub port: ${keys[at]!}`,
                to: `Item: ${keys[at]!}`,
                fromSite: "c",
                toSite: sides[at] === 0 ? "r" : "l",
              }),
            ),
          ],
        },
      ],
    )
  },
})
