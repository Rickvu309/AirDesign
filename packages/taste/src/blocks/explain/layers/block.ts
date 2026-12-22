import { pastMost, BlockPropertyError, type Item, items, keysOf, counts, quote } from "../../../tree/index.js"
import {
  type Child,
  type LayoutFrame,
  columnFrame,
  gridFrame,
  noPadding,
  originBox,
  rowFrame,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 2, most: 5, mostParts: 5, groups: 3, partsAcross: 8 })

type Band = Item<"name" | "parts" | "gives">
type Group = Item<"name" | "from" | "to">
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
    if (named.indexOf(name) !== at) refuse("bands", `two bands are named ${quote(name)}; draw one band per level`)
  })
  pastMost("bands", bands.length, rules.most, {
    things: "bands",
    reads: "a stack",
    fix: "Group finer levels as parts inside one band.",
  })
  pastMost("groups", groups.length, rules.groups, {
    things: "groups",
    reads: "a stack",
    fix: "Keep the groups the slide is about.",
  })
  for (const band of bands)
    pastMost("bands", partsOf(band).length, rules.mostParts, {
      things: `parts in ${quote(band.name)}`,
      reads: "a band",
      fix: "Show the finer detail on a slide of its own.",
    })
  const taken = new Set<number>()
  return groups.map(({ name, from, to }) => {
    const top = named.indexOf(from.trim())
    const bottom = named.indexOf(to.trim())
    if (name.trim() === "") refuse("groups", "name every group")
    if (top < 0 || bottom < 0) refuse("groups", `${quote(name)} must run from one band's name to another's`)
    if (bottom < top)
      refuse("groups", `${quote(name)} runs from ${quote(from)} down to ${quote(to)}; give the upper band first`)
    for (let at = top; at <= bottom; at += 1) {
      if (taken.has(at))
        refuse("groups", `${quote(named[at]!)} sits in two groups; a band belongs to one group at most`)
      taken.add(at)
    }
    return { name, top, rows: bottom - top + 1 }
  })
}

const middle = (name: string, child: Child, cell: { readonly row: number; readonly col: number }): LayoutFrame =>
  columnFrame(name, { sizing: { w: "fill", h: "fill" }, cell, align: "center-left" }, [child])

function band(kit: Kit, { name, gives, ...rest }: Band, key: string, at: number): Child {
  const parts = partsOf({ name, gives, ...rest })
  const partKeys = keysOf(parts)
  const partRows = Math.max(1, Math.ceil(parts.length / rules.partsAcross))
  const partColumns = Math.ceil(parts.length / partRows)
  const held: Child =
    parts.length === 0
      ? kit.part("caption", { name: `Parts: ${key}`, text: empty, emphasis: "muted" })
      : gridFrame(
          `Parts: ${key}`,
          {
            sizing: { w: "fill", h: "hug" },
            columns: Array.from({ length: partColumns }, () => ({ fr: 1 })),
            rows: Array.from({ length: partRows }, () => "hug" as const),
            gap: "{space.150}",
          },
          parts.map((part, each) =>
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
        )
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
        columnFrame(
          `Name: ${key}`,
          {
            sizing: { w: "fill", h: "fill" },
            cell: { row: 0, col: 0 },
            padding: { ...noPadding, r: "{gap.group}" },
            align: "center-left",
          },
          [kit.part("label", { name: `Band name: ${key}`, text: name, size: "heading-compact" })],
        ),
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
  evidence: ["Nested, stacked or ranked levels"],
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
      { min: rules.fewest, max: rules.most, deferMax: true },
    ),
    groups: items<"name" | "from" | "to">(["name", "from", "to"], [], { min: 0, max: rules.groups, deferMax: true }),
  },
  variants: [],
  build: ({ bands, groups }, kit) => {
    const brackets = checked(bands, groups)
    const keys = keysOf(bands.map(({ name }) => name))
    const groupKeys = keysOf(brackets.map(({ name }) => name))
    return gridFrame(
      "Layers",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        columns:
          brackets.length === 0
            ? [{ fr: 1 }]
            : [{ fr: "{layout.region.layers.stackShare}" }, { fr: "{layout.region.layers.bracketShare}" }],
        rows: bands.map(() => "hug"),
        gap: "{space.100}",
      },
      [
        ...bands.map((each, at) => band(kit, each, keys[at]!, at)),
        ...brackets.map(({ name, top, rows }, at): LayoutFrame =>
          rowFrame(
            `Group: ${groupKeys[at]!}`,
            {
              sizing: { w: "fill", h: "fill" },
              cell: { row: top, col: 1, rowSpan: rows },
              gap: "{gap.related}",
              align: "center-left",
            },
            [
              kit.part("bracket", { name: `Bracket: ${groupKeys[at]!}` }),
              kit.part("caption", { name: `Group name: ${groupKeys[at]!}`, text: name }),
            ],
          ),
        ),
      ],
    )
  },
})
