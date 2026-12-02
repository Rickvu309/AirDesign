import { BlockPropertyError, blockRules, type Item, items, keysOf, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 2, most: 3, nameChars: 12, zoneChars: 14, sideChars: 6 })

type Spot = readonly [number, number]
type Layout = {
  readonly height: `{${string}}`
  readonly domain: Spot
  readonly centres: readonly Spot[]
  readonly own: readonly Spot[]
  readonly shared: Readonly<Record<string, Spot>>
}

const two = blockRules({
  wide: 1.5,
  high: 1,
  left: 0.5,
  right: 1,
  middle: 0.5,
  leftOwn: 0.25,
  rightOwn: 1.25,
  both: 0.75,
})
const three = blockRules({
  wide: 1.5,
  high: 1.433,
  centre: 0.75,
  top: 0.5,
  left: 0.5,
  right: 1,
  low: 0.933,
  topOwn: 0.3,
  leftOwn: 0.26,
  rightOwn: 1.24,
  lowOwn: 1.04,
  leftPair: 0.38,
  rightPair: 1.12,
  pair: 0.54,
  lowPair: 1.05,
  core: 0.88,
})

const pair: Layout = {
  height: "{sizing.set}",
  domain: [two.wide, two.high],
  centres: [
    [two.left, two.middle],
    [two.right, two.middle],
  ],
  own: [
    [two.leftOwn, two.middle],
    [two.rightOwn, two.middle],
  ],
  shared: { "0+1": [two.both, two.middle] },
}

const trio: Layout = {
  height: "{sizing.venn.h}",
  domain: [three.wide, three.high],
  centres: [
    [three.centre, three.top],
    [three.left, three.low],
    [three.right, three.low],
  ],
  own: [
    [three.centre, three.topOwn],
    [three.leftOwn, three.lowOwn],
    [three.rightOwn, three.lowOwn],
  ],
  shared: {
    "0+1": [three.leftPair, three.pair],
    "0+2": [three.rightPair, three.pair],
    "1+2": [three.centre, three.lowPair],
    "0+1+2": [three.centre, three.core],
  },
}

type Set = Item<"name">
type Zone = Item<"in" | "says">

const none = "None"

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `venn: ${note}`)
}

const at = ([x, y]: Spot, [, high]: Spot) => ({ plot: { x, y: high - y } })

function zoneLabel(kit: Kit, name: string, text: string, bold: boolean, spot: Spot, domain: Spot): Child {
  return kit.part(
    "label",
    { name, text: bold ? `**${text}**` : text, size: "caption", align: "center", fit: "hug" },
    at(spot, domain),
  )
}

export const venn = defineBlock({
  name: "venn",
  need: "explain",
  purpose: "Show what two or three groups share.",
  guidance: `Name two or three sets, each in a few words, and say in zones what sits where they overlap: in names the sets, joined by " + ", such as "Online + In store". A zone you leave out reads None. Keep set names to ${String(rules.nameChars)} characters and zone words short; with three sets a zone between two of them holds about ${String(rules.sideChars)} characters. Use a two-by-two for two yes-or-no criteria.`,
  layout: "graph",
  minimum: blockRules({ w: 640 }),
  props: {
    sets: items(
      ["name"],
      [{ name: "Buy online" }, { name: "Buy in store" }],
      { min: rules.fewest, max: rules.most },
      [],
      "With one set use a statement or a list; four or more sets cannot show every overlap, so use an options table or a scorecard with one column per group",
    ),
    zones: items(["in", "says"], [{ in: "Buy online + Buy in store", says: "41% buy both" }], { min: 0, max: 4 }),
  },
  variants: [],
  build: ({ sets, zones }, kit) => {
    const named = sets.map(({ name }: Set) => name.trim())
    named.forEach((name, place) => {
      if (name === "") refuse("sets", "name every set")
      if (named.indexOf(name) !== place) refuse("sets", `two sets are named "${name}"; name each set once`)
      if (name.length > rules.nameChars)
        refuse("sets", `"${name}" is longer than ${String(rules.nameChars)} characters; name the set in fewer words`)
    })
    const layout = named.length === rules.most ? trio : pair
    const said = new Map<string, string>()
    for (const { in: inside, says } of zones as readonly Zone[]) {
      const members = inside.split("+").map((each) => each.trim())
      const places = members.map((each) => named.indexOf(each)).toSorted((one, two) => one - two)
      if (places.some((place) => place < 0) || places.length < 2 || new Set(places).size !== places.length)
        refuse("zones", `"${inside}" must name two or more of the sets, joined by " + "`)
      const key = places.join("+")
      if (said.has(key)) refuse("zones", `the zone "${inside}" is described twice`)
      const most = places.length === rules.fewest && named.length === rules.most ? rules.sideChars : rules.zoneChars
      if (says.trim().length > most)
        refuse("zones", `"${says}" is longer than ${String(most)} characters; say it in fewer words`)
      said.set(key, says.trim() === "" ? none : says.trim())
    }
    const keys = keysOf(named)
    const { domain } = layout
    return {
      type: "frame",
      name: "Venn",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "row", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-center" },
      },
      children: [
        {
          type: "frame",
          name: "Sets",
          props: {
            box: {
              x: 0,
              y: 0,
              w: "{sizing.venn.w}",
              h: layout.height,
              rotation: 0,
              flipH: false,
              flipV: false,
            },
            sizing: { w: "fixed", h: "fixed" },
            layout: {
              mode: "plot",
              x: { kind: "linear", min: 0, max: domain[0] },
              y: { kind: "linear", min: 0, max: domain[1] },
              padding: { t: 0, r: 0, b: 0, l: 0 },
            },
          },
          children: [
            ...layout.centres.map((centre, place) =>
              kit.part("set", { name: `Set: ${keys[place]!}` }, at(centre, domain)),
            ),
            ...layout.own.map((spot, place) =>
              zoneLabel(kit, `Name: ${keys[place]!}`, named[place]!, true, spot, domain),
            ),
            ...Object.entries(layout.shared).map(([key, spot]) =>
              zoneLabel(
                kit,
                `Zone: ${key
                  .split("+")
                  .map((place) => keys[Number(place)]!)
                  .join(" + ")}`,
                said.get(key) ?? none,
                false,
                spot,
                domain,
              ),
            ),
          ],
        },
      ],
    }
  },
})
