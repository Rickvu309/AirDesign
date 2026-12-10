import { BlockPropertyError, type Item, items, keysOf, counts, quote } from "../../../tree/index.js"
import { type Child, originBox, plotFrame, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 2, most: 3, nameChars: 12, zoneChars: 14, sideChars: 6 })

type Spot = readonly [number, number]
type Layout = {
  readonly diameter: number
  readonly width: number
  readonly height: number | `{${string}}`
  readonly domain: Spot
  readonly centres: readonly Spot[]
  readonly own: readonly Spot[]
  readonly shared: Readonly<Record<string, Spot>>
}

const pair = (kit: Kit, compact: boolean): Layout => {
  const middle = kit.number("{layout.region.venn.pair.middle}")
  const wide = kit.number("{layout.region.venn.pair.wide}")
  const diameter = compact ? kit.number("{part.set.size}") : kit.number("{sizing.venn.w}") / wide
  return {
    diameter,
    width: diameter * wide,
    height: diameter,
    domain: [wide, kit.number("{layout.region.venn.pair.high}")],
    centres: [
      [kit.number("{layout.region.venn.pair.left}"), middle],
      [kit.number("{layout.region.venn.pair.right}"), middle],
    ],
    own: [
      [kit.number("{layout.region.venn.pair.leftOwn}"), middle],
      [kit.number("{layout.region.venn.pair.rightOwn}"), middle],
    ],
    shared: { "0+1": [kit.number("{layout.region.venn.pair.both}"), middle] },
  }
}

const trio = (kit: Kit): Layout => {
  const centre = kit.number("{layout.region.venn.trio.centre}")
  const low = kit.number("{layout.region.venn.trio.low}")
  const pairHeight = kit.number("{layout.region.venn.trio.pair}")
  const wide = kit.number("{layout.region.venn.trio.wide}")
  const diameter = kit.number("{part.set.size}")
  return {
    diameter,
    width: wide * diameter,
    height: "{sizing.venn.h}",
    domain: [wide, kit.number("{layout.region.venn.trio.high}")],
    centres: [
      [centre, kit.number("{layout.region.venn.trio.top}")],
      [kit.number("{layout.region.venn.trio.left}"), low],
      [kit.number("{layout.region.venn.trio.right}"), low],
    ],
    own: [
      [centre, kit.number("{layout.region.venn.trio.topOwn}")],
      [kit.number("{layout.region.venn.trio.leftOwn}"), kit.number("{layout.region.venn.trio.lowOwn}")],
      [kit.number("{layout.region.venn.trio.rightOwn}"), kit.number("{layout.region.venn.trio.lowOwn}")],
    ],
    shared: {
      "0+1": [kit.number("{layout.region.venn.trio.leftPair}"), pairHeight],
      "0+2": [kit.number("{layout.region.venn.trio.rightPair}"), pairHeight],
      "1+2": [centre, kit.number("{layout.region.venn.trio.lowPair}")],
      "0+1+2": [centre, kit.number("{layout.region.venn.trio.core}")],
    },
  }
}

type Set = Item<"name">
type Zone = Item<"in" | "says">

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `venn: ${note}`)
}

const at = ([x, y]: Spot, [, high]: Spot) => ({ plot: { x, y: high - y } })

function zoneLabel(
  kit: Kit,
  name: string,
  text: string,
  weight: "regular" | "bold",
  spot: Spot,
  domain: Spot,
  size: "caption" | "heading-compact" = "caption",
): Child {
  return kit.part("label", { name, text, weight, size, align: "center", fit: "hug" }, at(spot, domain))
}

export const venn = defineBlock({
  name: "venn",
  evidence: ["Membership shared by two or three groups"],
  purpose: "Show what two or three groups share.",
  guidance: `Name two or three sets, each in a few words, and say in zones what sits where they overlap: in names the sets, joined by " + ", such as "Online + In store". Write None in a zone you know is empty; a zone you leave out stays blank. Keep set names to ${String(rules.nameChars)} characters and zone words short; with three sets a zone between two of them holds about ${String(rules.sideChars)} characters. Use a two-by-two for two yes-or-no criteria.`,
  layout: "graph",
  forms: ["default", "compact"],
  minimum: ({ sets }, form) => ({
    w: sets.length === rules.fewest && form === "default" ? "{sizing.venn.w}" : "{sizing.venn.minimum.w}",
  }),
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
  build: ({ sets, zones }, kit, form) => {
    const named = sets.map(({ name }: Set) => name.trim())
    named.forEach((name, place) => {
      if (name === "") refuse("sets", "name every set")
      if (named.indexOf(name) !== place) refuse("sets", `two sets are named ${quote(name)}; name each set once`)
      if (name.length > rules.nameChars)
        refuse(
          "sets",
          `${quote(name)} is longer than ${String(rules.nameChars)} characters; name the set in fewer words`,
        )
    })
    const layout = named.length === rules.most ? trio(kit) : pair(kit, form === "compact")
    const said = new Map<string, string>()
    const seen = new Set<string>()
    for (const { in: inside, says } of zones as readonly Zone[]) {
      const members = inside.split("+").map((each) => each.trim())
      const places = members.map((each) => named.indexOf(each)).toSorted((one, two) => one - two)
      if (places.some((place) => place < 0) || places.length < 2 || new Set(places).size !== places.length)
        refuse("zones", `${quote(inside)} must name two or more of the sets, joined by " + "`)
      const key = places.join("+")
      if (seen.has(key)) refuse("zones", `the zone ${quote(inside)} is described twice`)
      const most = places.length === rules.fewest && named.length === rules.most ? rules.sideChars : rules.zoneChars
      if (says.trim().length > most)
        refuse("zones", `${quote(says)} is longer than ${String(most)} characters; say it in fewer words`)
      seen.add(key)
      if (says.trim() !== "") said.set(key, says.trim())
    }
    const keys = keysOf(named)
    const { domain } = layout
    return rowFrame(
      "Venn",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, align: "top-center" },
      [
        plotFrame(
          "Sets",
          {
            box: originBox(layout.width, layout.height),
            sizing: { w: "fixed", h: "fixed" },
            x: { kind: "linear", min: 0, max: domain[0] },
            y: { kind: "linear", min: 0, max: domain[1] },
          },
          [
            ...layout.centres.map((centre, place) =>
              kit.part(
                "set",
                { name: `Set: ${keys[place]!}` },
                {
                  ...at(centre, domain),
                  box: originBox(layout.diameter, layout.diameter),
                },
              ),
            ),
            ...layout.own.map((spot, place) =>
              zoneLabel(kit, `Name: ${keys[place]!}`, named[place]!, "bold", spot, domain),
            ),
            ...Object.entries(layout.shared).flatMap(([key, spot]) => {
              const text = said.get(key)
              if (text === undefined) return []
              const mainOverlap = named.length === rules.fewest
              const fits =
                mainOverlap &&
                kit.labelSize(`**${text}**`, "body").w <=
                  layout.diameter * kit.number("{layout.region.venn.pair.labelShare}")
              return [
                zoneLabel(
                  kit,
                  `Zone: ${key
                    .split("+")
                    .map((place) => keys[Number(place)]!)
                    .join(" + ")}`,
                  text,
                  mainOverlap ? "bold" : "regular",
                  spot,
                  domain,
                  fits ? "heading-compact" : "caption",
                ),
              ]
            }),
          ],
        ),
      ],
    )
  },
})
