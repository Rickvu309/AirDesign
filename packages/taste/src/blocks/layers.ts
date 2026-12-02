import { BlockPropertyError, type Item, items, keysOf, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 2, most: 5, mostParts: 5, groups: 3 })

type Band = Item<"name" | "parts" | "gives">
type Group = Item<"name" | "from" | "to">

const none = { t: 0, r: 0, b: 0, l: 0 } as const
const inset = { t: "{inset.text}", r: "{inset.card}", b: "{inset.text}", l: "{inset.card}" } as const
const empty = "Nothing at this level yet"

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `layers: ${note}`)
}

const partsOf = ({ parts }: Band) =>
  parts
    .split("\n")
    .map((each) => each.trim())
    .filter((each) => each !== "")

function checked(bands: readonly Band[], groups: readonly Group[]) {
  const named = bands.map(({ name }) => name.trim())
  named.forEach((name, at) => {
    if (name === "") refuse("bands", "name every band")
    if (named.indexOf(name) !== at) refuse("bands", `two bands are named "${name}"; draw one band per level`)
  })
  for (const band of bands)
    if (partsOf(band).length > rules.mostParts)
      refuse(
        "bands",
        `"${band.name}" holds ${String(partsOf(band).length)} parts; keep ${String(rules.mostParts)} at most and show the finer detail on a slide of its own`,
      )
  const taken = new Set<number>()
  return groups.map(({ name, from, to }) => {
    const top = named.indexOf(from.trim())
    const bottom = named.indexOf(to.trim())
    if (name.trim() === "") refuse("groups", "name every group")
    if (top < 0 || bottom < 0) refuse("groups", `"${name}" must run from one band's name to another's`)
    if (bottom < top) refuse("groups", `"${name}" runs from "${from}" down to "${to}"; give the upper band first`)
    for (let at = top; at <= bottom; at += 1) {
      if (taken.has(at)) refuse("groups", `"${named[at]!}" sits in two groups; a band belongs to one group at most`)
      taken.add(at)
    }
    return { name, top, rows: bottom - top + 1 }
  })
}

const middle = (name: string, child: Child, cell: { readonly row: number; readonly col: number }): LayoutFrame => ({
  type: "frame",
  name,
  props: {
    sizing: { w: "fill", h: "fill" },
    cell,
    layout: { mode: "column", gap: 0, padding: none, align: "center-left" },
  },
  children: [child],
})

function band(kit: Kit, { name, gives, ...rest }: Band, key: string, at: number): Child {
  const parts = partsOf({ name, gives, ...rest })
  const partKeys = keysOf(parts)
  const held: Child =
    parts.length === 0
      ? kit.part("caption", { name: `Parts: ${key}`, text: empty, emphasis: "muted" })
      : {
          type: "frame",
          name: `Parts: ${key}`,
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: parts.map(() => ({ fr: 1 })),
              rows: ["hug"],
              gap: "{space.150}",
              padding: none,
            },
          },
          children: parts.map((part, each) =>
            kit.part(
              "node",
              {
                name: `Part: ${partKeys[each]!}`,
                text: part,
                tone: "plain",
                size: "detail",
                align: "center",
              },
              { sizing: { w: "fill", h: "fill" } },
            ),
          ),
        }
  return kit.part(
    "card",
    { name: `Band: ${key}` },
    {
      sizing: { w: "fill", h: "hug" },
      cell: { row: at, col: 0 },
      layout: {
        mode: "grid",
        columns: [{ fr: "{layout.region.layers.nameShare}" }, { fr: "{layout.region.layers.heldShare}" }],
        rows: gives.trim() === "" ? ["hug"] : ["hug", "hug"],
        gap: "{gap.related}",
        padding: inset,
      },
      children: [
        {
          type: "frame",
          name: `Name: ${key}`,
          props: {
            sizing: { w: "fill", h: "fill" },
            cell: { row: 0, col: 0 },
            layout: { mode: "column", gap: 0, padding: { ...none, r: "{gap.group}" }, align: "center-left" },
          },
          children: [kit.part("label", { name: `Band name: ${key}`, text: name, size: "heading-compact" })],
        },
        middle(`Held: ${key}`, held, { row: 0, col: 1 }),
        ...(gives.trim() === ""
          ? []
          : [
              middle(`Serves: ${key}`, kit.part("caption", { name: `Gives: ${key}`, text: gives }), {
                row: 1,
                col: 1,
              }),
            ]),
      ],
    },
  )
}

export const layers = defineBlock({
  name: "layers",
  need: "explain",
  purpose: "Show what sits on what.",
  guidance:
    "List the bands top to bottom, with the foundation last; give each band one kind of part and say, in gives, what it gives to the band above. Keep two to five levels: group finer levels as parts inside one band. Groups put a bracket beside neighbouring bands, such as the ones one team runs.",
  layout: "sequence",
  minimum: { w: "{sizing.layers.minimum.w}" },
  props: {
    bands: items(
      ["name", "parts", "gives"],
      [
        {
          name: "Channels",
          parts: "Mobile app\nWeb banking\nBranch tablets",
          gives: "Serves customers wherever they bank",
        },
        {
          name: "Products",
          parts: "Payments\nAccounts and cards\nLending",
          gives: "Serves every channel the same products",
        },
        {
          name: "Data",
          parts: "Customer record\nLedger\nRisk models",
          gives: "Gives every product one view of each customer",
        },
        {
          name: "Infrastructure",
          parts: "Cloud hosting\nIdentity\nMonitoring",
          gives: "Runs and secures the data and products above",
        },
      ],
      { min: rules.fewest, max: rules.most },
    ),
    groups: items<"name" | "from" | "to">(["name", "from", "to"], [], { min: 0, max: rules.groups }),
  },
  variants: [],
  build: ({ bands, groups }, kit) => {
    const brackets = checked(bands, groups)
    const keys = keysOf(bands.map(({ name }) => name))
    const groupKeys = keysOf(brackets.map(({ name }) => name))
    return {
      type: "frame",
      name: "Layers",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "grid",
          columns:
            brackets.length === 0
              ? [{ fr: 1 }]
              : [{ fr: "{layout.region.layers.stackShare}" }, { fr: "{layout.region.layers.bracketShare}" }],
          rows: bands.map(() => "hug"),
          gap: "{space.100}",
          padding: none,
        },
      },
      children: [
        ...bands.map((each, at) => band(kit, each, keys[at]!, at)),
        ...brackets.map(({ name, top, rows }, at): LayoutFrame => ({
          type: "frame",
          name: `Group: ${groupKeys[at]!}`,
          props: {
            sizing: { w: "fill", h: "fill" },
            cell: { row: top, col: 1, rowSpan: rows },
            layout: { mode: "row", gap: "{gap.related}", padding: none, align: "center-left" },
          },
          children: [
            kit.part("bracket", { name: `Bracket: ${groupKeys[at]!}` }),
            kit.part("caption", { name: `Group name: ${groupKeys[at]!}`, text: name }),
          ],
        })),
      ],
    }
  },
})
