import { type NodeId, propOf } from "@airdesign/doom"
import { BlockPropertyError, choice, items, names, counts, quote } from "../../../tree/index.js"
import { type Child, columnFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit, LegendEntry } from "../../../parts/index.js"
import { architectureIcons, architectureZones } from "./architecture-icons.js"
import { defineBlock } from "../../../families/kit/index.js"
import { hubSlide } from "./hub-slide.js"
import {
  checkLinks,
  connect,
  keysFor,
  layersOf,
  ranksOf,
  zoneFills,
  zoneLayout,
  type Zone,
  type ZoneLink,
  type ZonePart,
} from "../../../families/zones/index.js"
import { cardHeightOf, cardsFor } from "../../../families/zones/index.js"
import { checkPath, wordsFit } from "../../../families/zones/index.js"
import { linesRunningTogether } from "../../../line-problems.js"

const rules = counts({ layers: 3, zoned: 4, across: 3, elements: 9, links: 12, path: 6, zones: 6 })

const entered = { ...noPadding, t: "{space.100}" } as const

const poster = counts({ layers: 16, across: 8, elements: 20, links: 26, path: 20, zones: 14 })
const sizes = ["auto", "slide", "poster"] as const
type Counts = {
  readonly size: (typeof sizes)[number]
  readonly elements: readonly ZonePart[]
  readonly links: readonly unknown[]
  readonly path: readonly string[]
  readonly zones: readonly Zone[]
}

function fitsCounts({ elements, links, path, zones }: Counts, limits: typeof rules | typeof poster) {
  return (
    elements.length <= limits.elements &&
    links.length <= limits.links &&
    path.length <= limits.path &&
    zones.length <= limits.zones
  )
}

function fits(input: Counts, limits: typeof rules | typeof poster, layers: number) {
  const rows = input.elements.map(({ layer }) => layer.trim())
  return (
    fitsCounts(input, limits) &&
    new Set(rows).size <= layers &&
    rows.every((layer) => rows.filter((name) => name === layer).length <= limits.across)
  )
}

function formOf(input: Counts) {
  if (input.size === "poster") return "poster"
  const fitsSlide = fits(input, rules, input.zones.length === 0 ? rules.layers : rules.zoned)
  return input.size === "auto" && !fitsSlide ? "poster" : undefined
}

function neighboursOnly(
  elements: readonly ZonePart[],
  links: readonly { readonly from: string; readonly to: string }[],
) {
  const layers = [...new Set(elements.map(({ layer }) => layer.trim()))]
  const rank = new Map(elements.map(({ name, layer }) => [name.trim(), layers.indexOf(layer.trim())]))
  return links.every(({ from, to }) => Math.abs((rank.get(from.trim()) ?? 0) - (rank.get(to.trim()) ?? 0)) === 1)
}

function chained<Part extends ZonePart>(
  elements: readonly Part[],
  links: readonly { readonly from: string; readonly to: string }[],
): readonly Part[] {
  const layerOf = new Map(elements.map(({ name, layer }) => [name.trim(), layer.trim()]))
  const beside = new Map<string, string[]>()
  for (const { from, to } of links) {
    const [a, b] = [from.trim(), to.trim()]
    if (a === b || layerOf.get(a) === undefined || layerOf.get(a) !== layerOf.get(b)) continue
    beside.set(a, [...(beside.get(a) ?? []), b])
    beside.set(b, [...(beside.get(b) ?? []), a])
  }
  const placed = new Set<string>()
  const walk = (start: string): readonly string[] => {
    const order = [start]
    placed.add(start)
    for (let at = start; ;) {
      const next = (beside.get(at) ?? []).find((name) => !placed.has(name))
      if (next === undefined) return order
      order.push(next)
      placed.add(next)
      at = next
    }
  }
  const byName = new Map(elements.map((part) => [part.name.trim(), part]))
  return [...new Set(elements.map(({ layer }) => layer.trim()))].flatMap((layer) => {
    const names = elements.filter((part) => part.layer.trim() === layer).map(({ name }) => name.trim())
    const ends = names.filter((name) => (beside.get(name)?.length ?? 0) <= 1)
    const order = names.every((name) => (beside.get(name)?.length ?? 0) <= 2)
      ? [...ends, ...names].flatMap((name) => (placed.has(name) ? [] : walk(name)))
      : names
    return (order.length === names.length ? order : names).map((name) => byName.get(name)!)
  })
}

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `architecture: ${note}`)
}

const onPath = (path: readonly string[], from: string, to: string) =>
  path.some((name, at) => name === to && path[at - 1] === from)

const useDiscs = (parts: readonly ZonePart[]) =>
  parts.every(({ icon }) => icon?.trim() && (!icon.includes("/") || icon.trim().startsWith("lucide/")))

function keyOf(
  kit: Kit,
  {
    path,
    links,
    elements,
    notation,
  }: {
    readonly notation: string
    readonly path: readonly string[]
    readonly links: readonly ZoneLink[]
    readonly elements: readonly ZonePart[]
  },
  group?: "Layer" | "Network zone" | "band",
): Child {
  if (notation === "classic") {
    const zoned = group === "Network zone"
    const how = zoned || links.some(({ over }) => over.trim() !== "")
    const entries: LegendEntry[] = [
      { part: "arrow", words: how ? "Call or data flow: what [how]" : "Call or data flow" },
    ]
    if (path.length > 1) entries.push({ part: "swatch", props: { mark: "path" }, words: "Highlighted path" })
    if (group)
      entries.push({
        part: "swatch",
        props: { mark: "group" },
        words: zoned ? "Where parts run (cloud, network or subnet)" : group,
      })
    return kit.part("legend", { name: "Key", entries, sampleSize: "diagram" }, { sizing: { w: "fill", h: "hug" } })
  }
  const round = group === "band" && useDiscs(elements)
  const treatment = "path"
  const all = links.every(({ from, to }) => onPath(path, from, to))
  const entries: LegendEntry[] = [
    {
      part: "arrow",
      props: { treatment, emphasis: all ? "emphasised" : "default" },
      words: "Call or data flow",
    },
  ]
  if (path.length > 0)
    entries.push({ part: "swatch", props: { mark: round ? "disc" : "selected" }, words: "Part on the path" })
  if (elements.some(({ name }) => !path.includes(name)))
    entries.push({
      part: "swatch",
      props: { mark: round ? "ring" : "hollow" },
      words: path.length ? "Other part" : "Part",
    })
  if (!all && path.length > 1)
    entries.push({
      part: "arrow",
      props: { treatment, emphasis: "emphasised" },
      words: "**Path link**",
      sample: "Key: Path link swatch",
    })
  if (group === "band") entries.push({ part: "swatch", props: { mark: "band" }, words: "Layer" })
  else if (group) entries.push({ part: "swatch", props: { mark: "group" }, words: group })
  return kit.part(
    "legend",
    { name: "Key", entries, sampleSize: "diagram", spacing: group === "Layer" ? "chart" : "standard" },
    { sizing: { w: group === "Layer" ? "fill" : "hug", h: "hug" } },
  )
}

export const architecture = defineBlock({
  name: "architecture",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show a system's running parts in layers and the calls between them.",
  guidance: [
    "Use `system-context` to show the system boundary and its external actors. Use `sequence-diagram` to show messages in order, with separate calls and replies.",
    `List two to ${String(rules.layers)} layers in request order, or up to ${String(rules.zoned)} with zones. Give each layer up to ${String(rules.across)} cards and the whole diagram up to ${String(rules.elements)}. Give each part a short name, a type, a technology and its job. Keep neighbouring layers together inside each zone. Split the system at a boundary if links or captions crowd the slide. Size auto uses the slide limits first. Poster uses the wide page and numbers the path links; give those links \`says\` for the Steps panel.`,
    'Name the system in the slide title. For a left-to-right diagram, keep layer names and actions short and use up to two links between neighbouring layers. More links or long actions use stacked layers. Link parts in neighbouring layers. Without zones a link may also join two parts in one layer or skip a layer: the diagram then sets each layer as a column, so list two parts linked inside a layer next to each other. Keep one link per pair, from caller to receiver. Give the protocol in `over` when the brief names one, and leave it out when it does not. Without zones, say what the link does in two words or more in `says` and include any reply in that label, such as "Charges cards, gets receipts". Supply both `elements` and `links` for a new system. Set `path: []` or list the parts of one linked route in calling order.',
    architectureZones,
    architectureIcons,
  ].join("\n\n"),
  layout: "graph",
  formOf,
  fill: (props, kit) =>
    props.zones.length > 0 && props.notation === "visual" && formOf(props) !== "poster" ? zoneFills(kit, props) : [],
  fitWidth: true,
  minimum: ({ elements, links, zones }) => ({
    w:
      zones.length === 0 && !neighboursOnly(elements, links)
        ? "{layout.region.body.w}"
        : "{sizing.architecture.minimum.w}",
  }),
  savedDefaults: { notation: "classic" },
  props: {
    notation: choice(["visual", "classic"], "visual"),
    size: choice(sizes, "auto"),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      [
        {
          name: "Web shop",
          icon: "monitor",
          layer: "Clients",
          type: "Web app",
          technology: "React",
          does: "Shows the basket",
        },
        {
          name: "Mobile app",
          icon: "smartphone",
          layer: "Clients",
          type: "Native app",
          technology: "Kotlin",
          does: "Reorders items",
        },
        {
          name: "Orders API",
          icon: "server",
          layer: "Services",
          type: "API",
          technology: "Node.js",
          does: "Prices each order",
        },
        {
          name: "Orders DB",
          icon: "database",
          layer: "Data",
          type: "Database",
          technology: "PostgreSQL",
          does: "Holds orders",
        },
        {
          name: "Ledger",
          icon: "database",
          layer: "Data",
          type: "Database",
          technology: "PostgreSQL",
          does: "Logs each payment",
        },
      ],
      { min: 2, max: poster.elements, deferMax: true },
      ["icon"],
    ),
    links: items(
      ["from", "to"],
      [
        { from: "Web shop", to: "Orders API", says: "Places orders", over: "HTTPS" },
        { from: "Mobile app", to: "Orders API", says: "Places orders", over: "HTTPS" },
        { from: "Orders API", to: "Orders DB", says: "Writes orders", over: "SQL" },
        { from: "Orders API", to: "Ledger", says: "Records payments", over: "SQL" },
      ],
      { min: 1, max: poster.links, deferMax: true },
      ["says", "over"],
      "Give says to name what the link does. With zones, says is optional. Give over for the protocol when it is known.",
    ),
    path: names(["Mobile app", "Orders API", "Ledger"], { min: 0, max: poster.path, deferMax: true }),
    zones: items(["name", "icon"], [], { min: 0, max: poster.zones, deferMax: true }, ["within"]),
  },
  variants: [],
  advice: "Let fewer links leave or reach one part, or split the system over two slides.",
  fit: ({ doom, drawn, variables }) => {
    if (propOf(doom.nodes.get(drawn.id as NodeId), "origin")?.form === "poster") return
    const [pair] = linesRunningTogether(doom, [drawn], Number(variables["space.050"]))
    if (pair === undefined) return
    const name = (id: string) => propOf(doom.nodes.get(id as NodeId), "name") ?? "a link"
    refuse(
      "links",
      `${quote(name(pair[0]))} and ${quote(name(pair[1]))} would touch and read as one line: link fewer parts across the same gap, or list the parts in another order`,
    )
  },
  build: (given, kit, _form, width = kit.number("{layout.region.body.w}")) => {
    const links = given.links.map((link) => ({ ...link, over: link.over ?? "" }))
    const input = { ...given, links }
    const { elements, path, zones } = input
    const visual = given.notation === "visual"
    const cards = visual ? "service" : "bracketed"
    const shaded = visual ? path : []
    if (formOf(input) === "poster") {
      const split = (field: string, note: string): never => {
        const middle = Math.floor(elements.length / 2)
        const before = elements[middle - 1]?.name ?? "the entry tier"
        const after = elements[middle]?.name ?? "the data tier"
        return refuse(
          field,
          `${note}. To fit it, split it into two diagrams between ${quote(before)} and ${quote(after)} and use a handoff in both.`,
        )
      }
      if (!fits(input, poster, poster.layers))
        split("size", `the poster fits up to ${poster.elements} parts and ${poster.zones} zones`)
      return zoneLayout(
        {
          parts: elements,
          zones,
          links,
          path,
          limits: { most: poster.layers, across: poster.across },
          growth: 1,
          form: "poster",
          cards: "bracketed",
          needsOver: false,
          refuse: split,
        },
        kit,
      ).child
    }
    if (!fitsCounts(input, rules)) refuse("size", "use auto or poster for a larger system")

    if (zones.length > 0) {
      const symbolic =
        visual &&
        elements.length <= rules.layers &&
        new Set(elements.map(({ layer }) => layer.trim())).size === elements.length
      const { child } = zoneLayout(
        {
          parts: elements,
          zones,
          links,
          path,
          limits: { most: rules.zoned, across: rules.across },
          growth: kit.number("{sizing.architecture.growth}"),
          neighboursOnly: true,
          routing: "lanes",
          headRoom: shaded.length > 1 ? kit.number("{space.500}") : 0,
          emphasisePath: visual,
          shaded,
          cards: symbolic ? "symbol" : cards,
          tiled: symbolic,
          fields: symbolic,
          needsOver: false,
          refuse,
        },
        kit,
      )
      return columnFrame(
        "Architecture",
        {
          box: originBox("{layout.region.body.w}", "{layout.region.body.h}"),
          sizing: { w: "fixed", h: "fixed" },
          gap: "{gap.group}",
          align: "center-center",
        },
        [child, ...(visual || path.length < 2 ? [] : [keyOf(kit, input, "Network zone")])],
      )
    }
    const layers = layersOf(elements, { most: rules.layers, across: rules.across }, refuse)
    const rankOf = ranksOf(elements, layers)
    const adjacent = neighboursOnly(elements, links)
    if (adjacent) checkLinks(links, rankOf, { zoned: false, neighboursOnly: true, refuse, needsOver: false })
    const columns = layers.map((layer) => elements.filter((element) => element.layer.trim() === layer))
    const forward = links.every(({ from, to }) => rankOf.get(from.trim())! < rankOf.get(to.trim())!)
    const backward = links.every(({ from, to }) => rankOf.get(from.trim())! > rankOf.get(to.trim())!)
    const hubLayers = backward ? layers.toReversed() : layers
    const symbols = visual && width >= kit.number("{layout.region.body.w}") && adjacent && (forward || backward)
    const room = undefined
    if (symbols) {
      checkPath(path, links, refuse)
      wordsFit(kit, "elements", elements, refuse)
    }
    const hub = symbols
      ? hubSlide(
          {
            columns: hubLayers.map((layer) =>
              elements
                .filter((element) => element.layer.trim() === layer)
                .toSorted((a, b) => Number(path.includes(b.name)) - Number(path.includes(a.name))),
            ),
            layers: hubLayers,
            links,
            path,
            keyFor: keysFor(elements, layers),
            width,
            height: kit.number("{layout.region.body.h}"),
          },
          kit,
        )
      : undefined
    if (hub !== undefined)
      return columnFrame(
        "Architecture",
        {
          box: originBox("{layout.region.body.w}", "{layout.region.body.h}"),
          sizing: { w: "fixed", h: "hug" },
          align: "top-left",
        },
        [hub],
      )
    if (!adjacent) {
      const tiled = false
      const { child } = zoneLayout(
        {
          parts: symbols
            ? columns.flatMap((column) =>
                column.toSorted((a, b) => Number(path.includes(b.name)) - Number(path.includes(a.name))),
              )
            : chained(elements, links),
          zones,
          links,
          path,
          limits: { most: rules.layers, across: rules.across },
          growth: kit.number("{sizing.architecture.growth}"),
          emphasisePath: visual,
          shaded,
          cards: symbols ? "symbol" : cards,
          routing: symbols ? "lanes" : "automatic",
          needsOver: false,
          headRoom: room ?? kit.number(shaded.length > 1 ? "{space.500}" : "{space.200}"),
          spreadPorts: true,
          tiled,
          refuse,
        },
        kit,
      )
      return columnFrame(
        "Architecture",
        {
          box: originBox("{layout.region.body.w}", 0),
          sizing: { w: "fixed", h: "hug" },
          gap: symbols ? "{gap.group}" : "{gap.related}",
          ...(symbols ? { align: "center-center" as const } : {}),
        },
        [child, ...(visual ? [] : [keyOf(kit, input, symbols ? "band" : undefined)])],
      )
    }
    checkPath(path, links, refuse)
    const keyFor = keysFor(elements, layers)
    const height = cardHeightOf(elements, kit.number("{sizing.serviceCard.w}"), kit, true, cards)
    const cardsIn = cardsFor(
      elements,
      path,
      keyFor,
      { sizing: { w: "fill", h: "fill", maxW: "{sizing.node}" } },
      kit,
      undefined,
      shaded,
      cards,
    )
    const bands = layers.map((layer, rank) =>
      kit.part(
        "boundary",
        { name: keyFor(layer) },
        {
          sizing: { w: "fill", h: "hug" },
          graph: { rank },
          children: [
            rowFrame(
              `${keyFor(layer)} cards`,
              {
                sizing: { w: "fill", h: "hug" },
                gap: "{gap.group}",
                padding: rank === 0 ? noPadding : entered,
                align: "center-center",
              },
              cardsIn(layer),
            ),
          ],
        },
      ),
    )
    const lines = connect(links, rankOf, cards).map(({ from, to, label }) =>
      kit.part("arrow", {
        name: `${keyFor(from)} to ${keyFor(to)}`,
        from: keyFor(from),
        to: keyFor(to),
        label,
        treatment: visual ? "path" : "connector",
        direction: rankOf.get(to)! > rankOf.get(from)! ? "down" : "up",
        emphasis: onPath(shaded, from, to) ? "emphasised" : "default",
      }),
    )
    return columnFrame(
      "Architecture",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug", minH: height },
        gap: "{gap.related}",
      },
      [
        {
          type: "frame",
          name: "System",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "graph",
              direction: "down",
              arrange: "ranks",
              rankGap: "{space.300}",
              gap: "{gap.group}",
              padding: noPadding,
            },
          },
          children: [...bands, ...lines],
        },
        keyOf(kit, input, "Layer"),
      ],
    )
  },
})
