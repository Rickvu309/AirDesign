import { pastMost, BlockPropertyError, counts, filled, items, names, quote, advise } from "../../../tree/index.js"
import type { Item } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { rowsLayout } from "../../../families/rows/index.js"
import { fitPoster, rowsFormOf, rowsSize, type RowsForm, type RowsSize } from "../../../families/rows/index.js"
import { litPath, protocolKey, roomedGraph, rowsView } from "../../../families/rows/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

type Domain = Item<"name", "icon">
type System = Item<"name" | "layer" | "does", "type" | "owner" | "icon">
type Input = {
  readonly size: RowsSize
  readonly estate: string
  readonly finding: string
  readonly zones: readonly Domain[]
  readonly elements: readonly System[]
  readonly links: readonly ZoneLink[]
  readonly path: readonly string[]
}

const slide = counts({ domains: 3, perDomain: 2, outside: 2, links: 8 })
const poster = counts({ domains: 4, perDomain: 3, outside: 2, links: 12 })
const neighbours =
  "Use system-context for one system and its neighbours. Use microservices-map for the services of one product."
const split = "Split a large estate into an estate summary and one view per domain."

const sizes = {
  slide: {
    "card.w": "{sizing.systemLandscape.slide.card.w}",
    columnGap: "{sizing.systemLandscape.slide.columnGap}",
    icons: "{sizing.systemLandscape.slide.icons}",
    labelRoom: "{sizing.systemLandscape.slide.labelRoom}",
    pad: "{sizing.systemLandscape.slide.pad}",
    peopleGap: "{sizing.systemLandscape.slide.peopleGap}",
    rowGap: "{sizing.systemLandscape.slide.rowGap}",
  },
  poster: {
    "card.w": "{sizing.systemLandscape.poster.card.w}",
    columnGap: "{sizing.systemLandscape.poster.columnGap}",
    icons: "{sizing.systemLandscape.poster.icons}",
    labelRoom: "{sizing.systemLandscape.poster.labelRoom}",
    pad: "{sizing.systemLandscape.poster.pad}",
    peopleGap: "{sizing.systemLandscape.poster.peopleGap}",
    rowGap: "{sizing.systemLandscape.poster.rowGap}",
  },
} as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `system-landscape: ${note}`)
}

const isPerson = (type = "") => type.trim().toLowerCase() === "person"
const isSystem = (type = "") => ["", "software system"].includes(type.trim().toLowerCase())

function fits({ zones, elements, links }: Input, limits: typeof slide | typeof poster) {
  const names = new Set(zones.map(({ name }) => name.trim()))
  return (
    zones.length <= limits.domains &&
    links.length <= limits.links &&
    elements.filter(({ layer }) => !names.has(layer.trim())).length <= limits.outside &&
    zones.every(({ name }) => elements.filter(({ layer }) => layer.trim() === name.trim()).length <= limits.perDomain)
  )
}

const formOf = (input: Input) => rowsFormOf(input.size, fits(input, slide))

function scope({ zones, elements, links }: Input, form: RowsForm) {
  if (zones.length < 2) refuse("zones", `Name two or more business domains as peers. ${neighbours}`)
  const domainOf = new Map<string, string>()
  for (const { name, layer, type } of elements) {
    const domain = zones.find((zone) => zone.name.trim() === layer.trim())?.name.trim()
    if (domain !== undefined) {
      if (!isSystem(type))
        refuse("elements", `Show ${quote(name)} as a whole software system. Open its containers with container-view.`)
      domainOf.set(name.trim(), domain)
    } else if (!isPerson(type) && !isSystem(type))
      refuse("elements", `Give ${quote(name)} the type Person or Software System, or put it in a domain.`)
  }
  for (const { from, to, says } of links)
    if (!says?.trim()) refuse("links", `Say what crosses from ${quote(from)} to ${quote(to)} in says.`)
  const crossing = links.some(({ from, to }) => {
    const one = domainOf.get(from.trim())
    const two = domainOf.get(to.trim())
    return one !== undefined && two !== undefined && one !== two
  })
  if (!crossing)
    advise(
      "links",
      "block-form",
      "no flow crosses between domains. Link two systems in different domains with a labelled flow.",
    )
  const systems = [...domainOf.keys()]
  const hub = systems.find((name) => links.every(({ from, to }) => from.trim() === name || to.trim() === name))
  if (systems.length > 2 && links.length > 2 && hub !== undefined)
    advise("links", "block-form", `${quote(hub)} joins every flow, so it is a focal system. ${neighbours}`)
  const limits = form === "poster" ? poster : slide
  const told =
    form === "poster"
      ? { reads: "a poster", fix: split }
      : { reads: "a slide", fix: `Use size poster for a larger estate. ${split}` }
  pastMost("zones", zones.length, limits.domains, { things: "domains", ...told })
  for (const { name } of zones)
    pastMost("elements", elements.filter(({ layer }) => layer.trim() === name.trim()).length, limits.perDomain, {
      things: `systems in ${quote(name)}`,
      ...told,
    })
  pastMost("elements", elements.length - domainOf.size, limits.outside, {
    things: "people and outside systems",
    ...told,
  })
  pastMost("links", links.length, limits.links, { things: "flows", ...told })
  return domainOf
}

function partsOf(elements: readonly System[], domainOf: ReadonlyMap<string, string>): readonly ZonePart[] {
  return elements.map(({ name, layer, type = "", does, owner = "", icon = "" }) => {
    const inside = domainOf.has(name.trim())
    const person = !inside && isPerson(type)
    return {
      name,
      layer: inside ? layer : "",
      type: person ? "Person" : "Software System",
      technology: inside ? (owner.trim() === "" ? "" : `Owner: ${owner.trim()}`) : person ? "" : "Outside system",
      does: does.trim(),
      icon,
    }
  })
}

function drawing(input: Input, form: RowsForm, kit: Kit, fill = 0, tall = 0) {
  const domainOf = scope(input, form)
  const v = (name: keyof (typeof sizes)["slide"]) => kit.number(sizes[form][name])
  const icons = v("icons") > 0
  const parts = partsOf(input.elements, domainOf).map((part) => (icons ? part : { ...part, icon: "" }))
  const cut = (_: string, note: string): never => refuse("elements", `${note}. ${split}`)
  const { lit, links } = litPath(input.path, input.links)
  const key = protocolKey(input.links)
  const heading = `System landscape: ${input.estate.trim()}. ${input.finding.trim()}`
  const least = kit.number("{sizing.systemLandscape.minimum.w}")
  const lay = (room: number | undefined) =>
    rowsLayout(
      {
        roomy: true,
        parts,
        zones: input.zones.map(({ name, icon = "" }) => ({ name, icon: icons ? icon : "" })),
        links,
        lit,
        fill,
        fillHeight: room,
        limits: { across: 1, cardWidth: v("card.w") },
        gap: {
          column: v("columnGap"),
          row: v("rowGap"),
          rowLeast: form === "poster" ? 0 : kit.number("{sizing.systemLandscape.rowLeast}"),
          people: v("peopleGap"),
          side: v("rowGap"),
          pad: v("pad"),
          labelRoom: v("labelRoom"),
        },
        refuse: form === "poster" ? cut : refuse,
      },
      kit,
    )
  const graph = roomedGraph(lay, { tall, heading, key, fill, least }, kit)
  const width = Math.max(graph.width, least)
  const gap = kit.number("{gap.related}")
  const height = Math.ceil(
    graph.height +
      kit.labelSize(`**${heading}**`, "body", width).h +
      (key === "" ? gap : 2 * gap + kit.labelSize(key, "caption", width).h),
  )
  if (form === "poster") fitPoster({ w: width, h: height }, kit, (note) => refuse("elements", `${note}. ${split}`))
  return { graph, heading, key, width, height, gap }
}

export const systemLandscape = defineBlock({
  name: "system-landscape",
  evidence: ["A system and the people or systems outside it"],
  family: "architecture-diagrams",
  checkLines: true,
  layout: "graph",
  purpose: "Show an estate's business domains, the systems each owns and the flows between them.",
  guidance: `List two or more business domains in zones. Put each software system in its owning domain with layer and give it an owner; leave an owner empty while it is not known and the system shows none. Keep systems whole. Leave layer empty for a Person or an outside system. Link at least two systems in different domains. Use says for what crosses and over for the protocol, and protocolMeaning to explain a protocol under the map. Name a finding the map shows, and list the parts of the one route it is about in path, in calling order, to light that route. Without a matching path the first link is lit; an empty path lights nothing. Size auto uses the slide limits first. ${neighbours}`,
  fitNotes: [
    "List parts in the order the main flow runs. Cards fill each boundary left to right, then wrap; outside parts sit to the right and people above. A link must join cards that sit side by side or one above the other. A link that skips a card, or crosses a wrapped row, is refused with the order to use. Keep `says` to 10 characters or fewer here.",
  ],
  advice: split,
  formOf,
  minimum: (props, _form, kit) => {
    return { w: drawing(props, formOf(props) ?? "slide", kit).width }
  },
  variants: [],
  props: {
    size: rowsSize(),
    estate: filled("Northwind Freight"),
    finding: filled("Billing waits on the shipment tracker"),
    zones: items(
      ["name"],
      [{ name: "Sales" }, { name: "Operations" }, { name: "Finance" }],
      { min: 2, max: poster.domains, deferMax: true },
      ["icon"],
      neighbours,
    ),
    elements: items(
      ["name", "layer", "does"],
      [
        {
          name: "Customer portal",
          type: "Software System",
          layer: "Sales",
          does: "Takes bookings",
          owner: "Digital team",
          icon: "tech/react",
        },
        {
          name: "Quote engine",
          type: "Software System",
          layer: "Sales",
          does: "Prices quotes",
          owner: "Pricing team",
          icon: "calculator",
        },
        {
          name: "Shipment tracker",
          type: "Software System",
          layer: "Operations",
          does: "Tracks shipments",
          owner: "Freight team",
          icon: "truck",
        },
        {
          name: "Warehouse system",
          type: "Software System",
          layer: "Operations",
          does: "Plans picking",
          owner: "Stock team",
          icon: "warehouse",
        },
        {
          name: "Billing system",
          type: "Software System",
          layer: "Finance",
          does: "Issues invoices",
          owner: "Finance team",
          icon: "tech/java",
        },
        {
          name: "General ledger",
          type: "Software System",
          layer: "Finance",
          does: "Books revenue",
          owner: "Finance team",
          icon: "aws/rds",
        },
      ],
      { min: 2, max: poster.domains * poster.perDomain + poster.outside, deferMax: true },
      ["type", "owner", "icon"],
      `Use a domain name as each system's layer. Leave layer empty for a Person or an outside system. Leave an owner empty while it is not known.`,
    ),
    links: items(
      ["from", "to", "says", "over"],
      [
        {
          from: "Customer portal",
          to: "Shipment tracker",
          says: "Sends bookings",
          over: "HTTPS",
        },
        { from: "Quote engine", to: "Warehouse system", says: "Sends quotes", over: "HTTPS" },
        {
          from: "Shipment tracker",
          to: "Billing system",
          says: "Sends deliveries",
          over: "Kafka",
        },
        {
          from: "Warehouse system",
          to: "General ledger",
          says: "Sends stock values",
          over: "SFTP",
        },
      ],
      { min: 1, max: poster.links, deferMax: true },
      ["protocolMeaning"],
      "Say what crosses in says and the protocol in over. Use protocolMeaning to explain a protocol under the map.",
    ),
    path: names(["Shipment tracker", "Billing system"], { min: 0, max: poster.links + 1, deferMax: true }),
  },
  fitWidth: true,
  fitHeight: true,
  build: (props, kit, _form, roomW, roomH) => {
    const form = formOf(props) ?? "slide"
    const most = kit.number(form === "poster" ? "{sizing.zonePoster.w}" : "{layout.region.systemLandscape.w}")
    const room = Math.min(roomW ?? most, most)
    const { graph, heading, key, width, height, gap } = drawing(
      props,
      form,
      kit,
      room,
      form === "poster" ? 0 : (roomH ?? kit.number("{layout.region.body.h}")),
    )
    return rowsView(
      {
        name: "System landscape",
        heading,
        headingSize: "small",
        key,
        graph: graph.child,
        width,
        regionWidth: room,
        height,
        gap,
        hug: formOf(props) !== "poster",
      },
      kit,
    )
  },
})
