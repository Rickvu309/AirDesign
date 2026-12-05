import { BlockPropertyError, items, names, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { architectureIcons, architectureZones } from "./architecture-icons.js"
import { defineBlock } from "./define-block.js"
import { cardHeightOf, cardsFor, checkLinks, checkPath, keysFor, layersOf, ranksOf, zoneLayout } from "./zone-layout.js"

const rules = counts({ layers: 3, zoned: 4, across: 3, elements: 9, links: 12, path: 6, zones: 6 })

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `architecture: ${note}`)
}

function keyOf(kit: Kit, path: boolean, zoned: boolean): Child {
  const entries = [
    { part: "arrow", words: "Call or data flow: what [how]" },
    ...(path ? [{ part: "swatch", props: { mark: "path" }, words: "Highlighted path" }] : []),
    { part: "swatch", props: { mark: "group" }, words: zoned ? "Where parts run (cloud, network or subnet)" : "Layer" },
  ]
  return kit.part("legend", { name: "Key", entries, sampleSize: "diagram" }, { sizing: { w: "fill", h: "hug" } })
}

export const architecture = defineBlock({
  name: "architecture",
  need: "explain",
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show a system's running parts in layers and the calls between them.",
  guidance: `Give each part a type, a technology and its job. Without zones, label each link with what it does in two words or more (\`says\`) and how it travels (\`over\`). A link joins neighbouring layers in the direction of the call; draw a reply as its own link. Path lists in order the parts the title follows.\n\n${architectureZones}\n\n${architectureIcons}`,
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
      "Give says to name what the link does. With zones, says is optional.",
    ),
    path: names(["Mobile app", "Orders API", "Ledger"], { min: 0, max: rules.path }),
    zones: items(["name", "icon"], [], { min: 0, max: rules.zones }, ["within"]),
  },
  variants: [],
  advice: "Let fewer links leave or reach one part, or split the system over two slides.",
  build: ({ elements, links, path, zones }, kit) => {
    if (zones.length > 0) {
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
          refuse,
        },
        kit,
      )
      return {
        type: "frame",
        name: "Architecture",
        props: {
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
        },
        children: [child, ...(path.length < 2 ? [] : [keyOf(kit, true, true)])],
      }
    }
    const layers = layersOf(elements, { most: rules.layers, across: rules.across }, refuse)
    const rankOf = ranksOf(elements, layers)
    checkLinks(links, rankOf, { zoned: false, neighboursOnly: true, refuse })
    checkPath(path, links, refuse)
    const keyFor = keysFor(elements, layers)
    const height = cardHeightOf(elements, kit.number("{sizing.serviceCard.w}"), kit)
    const cardsIn = cardsFor(elements, path, keyFor, { sizing: { w: "fill", h: "fill", maxW: "{sizing.node}" } }, kit)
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
        label: `${says.trim()} [${over.trim()}]`,
        direction: rankOf.get(to)! > rankOf.get(from)! ? "down" : "up",
      }),
    )
    return {
      type: "frame",
      name: "Architecture",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug", minH: height },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        {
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
        keyOf(kit, path.length > 1, false),
      ],
    }
  },
})
