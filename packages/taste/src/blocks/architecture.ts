import { BlockPropertyError, type Item, items, keysOf, names, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { architectureIcons, architectureZones } from "./architecture-icons.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ layers: 3, zoned: 4, across: 3, elements: 9, links: 12, path: 6, words: 2, zones: 6 })

type Element = Item<"name" | "layer" | "type" | "technology" | "does", "icon">
type Link = Item<"from" | "to" | "over", "says">
type Zone = Item<"name" | "icon", "within">

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `architecture: ${note}`)
}

const twice = (list: readonly string[]) => list.find((each, at) => list.indexOf(each) !== at)

function layersOf(elements: readonly Element[], most: number): readonly string[] {
  const named = elements.map(({ name }) => name.trim())
  if (named.includes("")) refuse("elements", "name every part")
  const repeated = twice(named)
  if (repeated !== undefined) refuse("elements", `two parts are named "${repeated}"; give each its own name`)
  const layers = [...new Set(elements.map(({ layer }) => layer.trim()))]
  if (layers.includes("")) refuse("elements", "put every part in a layer")
  if (layers.length < 2 || layers.length > most)
    refuse("elements", `a system takes 2 to ${String(most)} layers, not ${String(layers.length)}`)
  const crowded = layers.find((layer) => elements.filter((each) => each.layer.trim() === layer).length > rules.across)
  if (crowded !== undefined)
    refuse("elements", `${crowded} holds more than ${String(rules.across)} parts: merge parts, or split the system`)
  const clash = named.find((name) => layers.includes(name))
  if (clash !== undefined) refuse("elements", `"${clash}" names a part and a layer; name the part apart from its layer`)
  return layers
}

function checkLinks(links: readonly Link[], rankOf: ReadonlyMap<string, number>, zoned: boolean): void {
  const joined = links.map(({ from, to }) => `${from} to ${to}`)
  const repeated = twice(joined)
  if (repeated !== undefined) refuse("links", `${repeated} is linked twice: say both in one label`)
  const both = links.find(({ from, to }) => joined.includes(`${to} to ${from}`))
  if (both !== undefined)
    refuse(
      "links",
      `${both.from} and ${both.to} link both ways: keep the link from the part that calls, and say the reply in its label, such as "Charges cards, gets receipts"`,
    )
  for (const { from, to, says = "", over } of links) {
    const ranks = [rankOf.get(from), rankOf.get(to)]
    const unknown = [from, to].find((_, at) => ranks[at] === undefined)
    if (unknown !== undefined) refuse("links", `${unknown} is no part: add it to elements, or fix its spelling`)
    if (Math.abs(ranks[0]! - ranks[1]!) !== 1)
      refuse("links", `${from} to ${to} must join neighbouring layers: move a part to the layer next to the other`)
    if (zoned && says.trim() !== "")
      refuse(
        "links",
        `with zones a link shows only how it travels: leave says out of ${from} to ${to}, and name the protocol in over`,
      )
    if (!zoned && says.trim().split(/\s+/).length < rules.words)
      refuse("links", `${from} to ${to}: say what the link does in two words or more, such as "Places orders"`)
    if (over.trim() === "") refuse("links", `${from} to ${to}: name how it travels, such as HTTPS, SQL or events`)
  }
}

function checkPath(path: readonly string[], links: readonly Link[]): void {
  const steps = path.slice(1).map((name, at) => `${path[at]!} to ${name}`)
  const linked = new Set(links.map(({ from, to }) => `${from} to ${to}`))
  const missing = steps.find((step) => !linked.has(step))
  if (missing !== undefined)
    refuse("path", `the path takes ${missing}, which no link joins: add the link, or fix the path`)
}

type Zoned = { readonly within: ReadonlyMap<string, string>; readonly ranks: (zone: string) => readonly number[] }

function zonesOf(zones: readonly Zone[], layers: readonly string[], parts: readonly string[]): Zoned {
  const named = zones.map(({ name }) => name.trim())
  if (named.includes("")) refuse("zones", "name every zone")
  const repeated = twice(named)
  if (repeated !== undefined) refuse("zones", `two zones are named "${repeated}"; give each its own name`)
  const clash = named.find((name) => parts.includes(name))
  if (clash !== undefined) refuse("zones", `"${clash}" names a part and a zone; name the zone apart from its parts`)
  const within = new Map(zones.map(({ name, within = "" }) => [name.trim(), within.trim()]))
  for (const [name, outer] of within) {
    if (outer !== "" && !within.has(outer))
      refuse("zones", `${name} sits within ${outer}, which is no zone: add it to zones, or fix its spelling`)
    const seen = new Set([name])
    for (let at = outer; at !== ""; at = within.get(at)!) {
      if (seen.has(at)) refuse("zones", `${name} sits within itself: leave within empty on the outermost zone`)
      seen.add(at)
    }
  }
  const ranks = (zone: string): readonly number[] =>
    [
      ...(layers.includes(zone) ? [layers.indexOf(zone)] : []),
      ...named.filter((each) => within.get(each) === zone).flatMap(ranks),
    ].toSorted((one, two) => one - two)
  for (const zone of named) {
    const held = ranks(zone)
    if (held.length === 0)
      refuse("zones", `${zone} holds no layer: name a layer after it, or set another zone's within to "${zone}"`)
    const missing = layers.findIndex((_, rank) => rank > held[0]! && rank < held.at(-1)! && !held.includes(rank))
    if (missing !== -1)
      refuse(
        "zones",
        `${zone} holds ${layers[held[0]!]!} and ${layers[held.at(-1)!]!} but not ${layers[missing]!}, which runs between them: place ${layers[missing]!} in ${zone} too, or list the parts so each zone's layers come together`,
      )
  }
  return { within, ranks }
}

const hugging = { w: "hug", h: "hug" } as const

function spread(
  { within }: Zoned,
  layers: readonly string[],
  kit: Kit,
): { readonly card: number; readonly gap: number } {
  const card = kit.number("{sizing.serviceCard.w}")
  const gap = kit.number("{space.1600}")
  const inset = kit.number("{part.boundary.zone.inset}")
  const heading = kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.iconGap}")
  const named = (name: string) => kit.labelSize(name, "label").w
  const row = (widths: readonly number[], apart: number) =>
    widths.reduce((sum, each) => sum + each, 0) + apart * (widths.length - 1)
  const widthOf = (zone: string, scale: number): number =>
    row(
      [
        ...layers.flatMap((layer) =>
          zone === ""
            ? within.has(layer)
              ? []
              : [Math.max(card * scale, named(layer))]
            : layer === zone
              ? [card * scale]
              : [],
        ),
        ...[...within].flatMap(([name, outer]) =>
          outer === zone ? [2 * inset + Math.max(heading + named(name), widthOf(name, scale))] : [],
        ),
      ],
      gap * scale,
    )
  const room = kit.number("{layout.region.body.w}")
  let [low, high] = [1, kit.number("{sizing.architecture.growth}")]
  if (widthOf("", high) <= room) low = high
  while ((high - low) * card > 1) {
    const middle = (low + high) / 2
    if (widthOf("", middle) <= room) low = middle
    else high = middle
  }
  return { card: Math.floor(card * low), gap: Math.floor(gap * low) }
}

function zonedSystem(
  { within, ranks }: Zoned,
  zones: readonly Zone[],
  layers: readonly string[],
  cardsIn: (layer: string) => readonly Child[],
  keyFor: (name: string) => string,
  lines: readonly Child[],
  apart: number,
  kit: Kit,
): Child {
  const iconOf = new Map(zones.map(({ name, icon }) => [name.trim(), icon.trim()]))
  const depthOf = (layer: string): number => {
    let depth = 1
    for (let at = within.get(layer) ?? ""; at !== ""; at = within.get(at) ?? "") depth += 1
    return depth
  }
  const deepest = Math.max(...layers.map(depthOf))
  const heading = kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.gap}")
  const laid = (name: string, mode: "row" | "column", children: readonly Child[], lower = 0): Child => ({
    type: "frame",
    name,
    props: {
      sizing: hugging,
      layout:
        mode === "row"
          ? { mode, gap: apart, padding: flat, align: "center-left" }
          : { mode, gap: "{gap.group}", padding: { ...flat, t: lower }, align: "center-center" },
    },
    children,
  })
  const held = (zone: string): readonly Child[] =>
    [
      ...layers.flatMap((layer, rank) => {
        if (zone === "" ? within.has(layer) : layer !== zone) return []
        const lower = (deepest - depthOf(layer)) * heading
        const node =
          zone === ""
            ? laid(
                `${keyFor(layer)} column`,
                "column",
                [
                  kit.part(
                    "boundary",
                    { name: keyFor(layer), outline: "titled" },
                    { children: [laid(`${keyFor(layer)} cards`, "column", cardsIn(layer))] },
                  ),
                ],
                lower,
              )
            : laid(`${keyFor(layer)} cards`, "column", cardsIn(layer), lower)
        return [{ low: rank, node }]
      }),
      ...[...within].flatMap(([name, outer]) =>
        outer === zone
          ? [
              {
                low: ranks(name)[0]!,
                node: kit.part(
                  "boundary",
                  { name: keyFor(name), outline: "zone", icon: iconOf.get(name) ?? "" },
                  { children: [laid(`${keyFor(name)} holds`, "row", held(name))] },
                ),
              },
            ]
          : [],
      ),
    ]
      .toSorted((one, two) => one.low - two.low)
      .map(({ node }) => node)
  return {
    type: "frame",
    name: "System",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: apart, padding: flat, align: "center-center" },
    },
    children: [...held(""), ...lines],
  }
}

function keyOf(kit: Kit, path: boolean, zoned: boolean): Child {
  const entries = [
    { part: "arrow", words: zoned ? "Call or data flow: how it travels" : "Call or data flow: what [how]" },
    ...(path ? [{ part: "swatch", props: { mark: "path" }, words: "Highlighted path" }] : []),
    ...(zoned ? [] : [{ part: "swatch", props: { mark: "group" }, words: "Layer" }]),
  ]
  return kit.part("legend", { name: "Key", entries, sampleSize: "diagram" }, { sizing: { w: "fill", h: "hug" } })
}

export const architecture = defineBlock({
  name: "architecture",
  need: "explain",
  purpose: "Show a system's running parts in layers and the calls between them.",
  guidance: [
    "Use `system-context` to show the system boundary and its external actors. Use `sequence-diagram` to show messages in order, with separate calls and replies.",
    `List two to ${String(rules.layers)} layers in request order, or up to ${String(rules.zoned)} with zones. Give each layer up to ${String(rules.across)} cards and the whole diagram up to ${String(rules.elements)}. Give each part a short name, a type, a technology and its job. Keep neighbouring layers together inside each zone. Split the system at a boundary if links or captions crowd the slide.`,
    'Join each pair of parts in neighbouring layers with one link from caller to receiver. Give the protocol in `over`. Without zones, say what the link does in two words or more in `says` and include any reply in that label, such as "Charges cards, gets receipts". Supply both `elements` and `links` for a new system. Set `path: []` or list the parts of one linked route in order.',
    architectureZones,
    architectureIcons,
  ].join("\n\n"),
  layout: "graph",
  minimum: { w: "{sizing.architecture.minimum.w}" },
  props: {
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      [
        {
          name: "Web shop",
          layer: "Clients",
          type: "Web app",
          technology: "React",
          does: "Shows the catalogue and basket",
        },
        {
          name: "Mobile app",
          layer: "Clients",
          type: "Mobile app",
          technology: "Kotlin",
          does: "Lets shoppers reorder",
        },
        { name: "Orders API", layer: "Services", type: "API", technology: "Node.js", does: "Prices and books orders" },
        { name: "Orders DB", layer: "Data", type: "Database", technology: "PostgreSQL", does: "Holds orders" },
        {
          name: "Ledger",
          layer: "Data",
          type: "Database",
          technology: "PostgreSQL",
          does: "Records each payment once",
        },
      ],
      { min: 2, max: rules.elements },
      ["icon"],
    ),
    links: items(
      ["from", "to", "over"],
      [
        { from: "Web shop", to: "Orders API", says: "Places orders", over: "HTTPS" },
        { from: "Mobile app", to: "Orders API", says: "Places orders", over: "HTTPS" },
        { from: "Orders API", to: "Orders DB", says: "Reads and writes orders", over: "SQL" },
        { from: "Orders API", to: "Ledger", says: "Records payments", over: "SQL" },
      ],
      { min: 1, max: rules.links },
      ["says"],
      "Give says without zones; leave it out with zones",
    ),
    path: names(["Mobile app", "Orders API", "Ledger"], { min: 0, max: rules.path }),
    zones: items(["name", "icon"], [], { min: 0, max: rules.zones }, ["within"]),
  },
  variants: [],
  advice: "Let fewer links leave or reach one part, or split the system over two slides.",
  build: ({ elements, links, path, zones }, kit) => {
    const layers = layersOf(elements, zones.length === 0 ? rules.layers : rules.zoned)
    const rankOf = new Map(elements.map(({ name, layer }) => [name, layers.indexOf(layer.trim())]))
    checkLinks(links, rankOf, zones.length > 0)
    checkPath(path, links)
    const parts = elements.map(({ name }) => name.trim())
    const zoned = zones.length === 0 ? undefined : zonesOf(zones, layers, parts)
    const zoneNames = zones.map(({ name }) => name.trim()).filter((name) => !layers.includes(name))
    const named = [...layers, ...parts, ...zoneNames]
    const keyed = keysOf(named, (at) => `Part ${String(at + 1)}`, ["System", "Key"])
    const keys = new Map(named.map((name, at) => [name, keyed[at]!]))
    const keyFor = (name: string) => keys.get(name.trim())!
    const inset = kit.number("{part.node.inset.detail}")
    const spaced = zoned === undefined ? undefined : spread(zoned, layers, kit)
    const cardWidth = spaced?.card ?? kit.number("{sizing.serviceCard.w}")
    const tallest = Math.max(
      ...elements.map(
        ({ name, type, technology, does }) =>
          kit.labelSize(
            [`**${name.trim()}**`, `[${type}: ${technology}]`, does].join("\n"),
            "caption",
            cardWidth - 2 * inset,
          ).h,
      ),
    )
    const cardHeight = tallest + 2 * inset + kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}")
    const cardsIn = (layer: string) =>
      elements
        .filter((each) => each.layer.trim() === layer)
        .map(({ name, type, technology, does, icon = "" }) =>
          kit.part(
            "node",
            {
              name: keyFor(name),
              text: name,
              type,
              technology,
              does,
              size: "detail",
              align: "center",
              emphasis: path.includes(name) ? "emphasised" : "default",
              icon: icon.trim(),
            },
            {
              sizing:
                zoned === undefined
                  ? { w: "fill", h: "fill", maxW: "{sizing.node}" }
                  : { w: "fixed", h: "hug", minH: cardHeight },
              ...(zoned === undefined
                ? {}
                : {
                    box: { x: 0, y: 0, w: cardWidth, h: 0, rotation: 0, flipH: false, flipV: false },
                  }),
            },
          ),
        )
    const bands = layers.map((layer, rank) =>
      kit.part(
        "boundary",
        { name: keyFor(layer) },
        { sizing: { w: "fill", h: "hug" }, graph: { rank }, children: cardsIn(layer) },
      ),
    )
    const lines = links.map(({ from, to, says = "", over }) =>
      kit.part("arrow", {
        name: `${keyFor(from)} to ${keyFor(to)}`,
        from: keyFor(from),
        to: keyFor(to),
        label: zoned === undefined ? `${says.trim()} [${over.trim()}]` : over.trim(),
        direction:
          rankOf.get(to)! > rankOf.get(from)!
            ? zoned === undefined
              ? "down"
              : "right"
            : zoned === undefined
              ? "up"
              : "left",
      }),
    )
    return {
      type: "frame",
      name: "Architecture",
      props: {
        ...(zoned === undefined
          ? {
              box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
              sizing: { w: "fixed", h: "hug", minH: cardHeight },
              layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
            }
          : {
              box: {
                x: 0,
                y: 0,
                w: "{layout.region.body.w}",
                h: "{layout.region.body.h}",
                rotation: 0,
                flipH: false,
                flipV: false,
              },
              sizing: { w: "fixed", h: "fixed" },
              layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "center-center" },
            }),
      },
      children: [
        zoned !== undefined && spaced !== undefined
          ? zonedSystem(zoned, zones, layers, cardsIn, keyFor, lines, spaced.gap, kit)
          : {
              type: "frame",
              name: "System",
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: {
                  mode: "graph",
                  direction: "down",
                  arrange: "ranks",
                  rankGap: "{space.350}",
                  gap: "{gap.group}",
                  padding: flat,
                },
              },
              children: [...bands, ...lines],
            },
        ...(zoned !== undefined && path.length < 2 ? [] : [keyOf(kit, path.length > 1, zoned !== undefined)]),
      ],
    }
  },
})
