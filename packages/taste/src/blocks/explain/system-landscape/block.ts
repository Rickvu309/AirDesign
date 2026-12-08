import { BlockPropertyError, counts, filled, items } from "../../../block-props.js"
import type { Item } from "../../../block-props.js"
import type { Kit } from "../../../parts/define-part.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { rowsLayout } from "../../../families/rows/rows-layout.js"
import { fitPoster, rowsFormOf, rowsSize, type RowsForm, type RowsSize } from "../../../families/rows/rows-poster.js"
import { keyLines, protocolKey, rowsView, wholeEntries } from "../../../families/rows/rows-view.js"
import type { ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"

type Domain = Item<"name", "icon">
type System = Item<"name" | "layer" | "does", "type" | "owner" | "icon">
type Input = {
  readonly size: RowsSize
  readonly estate: string
  readonly finding: string
  readonly zones: readonly Domain[]
  readonly elements: readonly System[]
  readonly links: readonly ZoneLink[]
}

const slide = counts({ domains: 3, perDomain: 2, outside: 2, links: 8 })
const poster = counts({ domains: 4, perDomain: 3, outside: 2, links: 12 })
const neighbours =
  "Use system-context for one system and its neighbours. Use microservices-map for the services of one product."
const split = "Split a large estate into an estate summary and one view per domain."
const unowned = "Owner to be agreed"

const sizes = {
  slide: {
    "card.w": "{sizing.systemLandscape.slide.card.w}",
    columnGap: "{sizing.systemLandscape.slide.columnGap}",
    icons: "{sizing.systemLandscape.slide.icons}",
    threeLineLabels: "{sizing.systemLandscape.slide.threeLineLabels}",
    labelRoom: "{sizing.systemLandscape.slide.labelRoom}",
    pad: "{sizing.systemLandscape.slide.pad}",
    peopleGap: "{sizing.systemLandscape.slide.peopleGap}",
    rowGap: "{sizing.systemLandscape.slide.rowGap}",
  },
  poster: {
    "card.w": "{sizing.systemLandscape.poster.card.w}",
    columnGap: "{sizing.systemLandscape.poster.columnGap}",
    icons: "{sizing.systemLandscape.poster.icons}",
    threeLineLabels: "{sizing.systemLandscape.poster.threeLineLabels}",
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
        refuse("elements", `Show "${name}" as a whole software system. Open its containers with container-view.`)
      domainOf.set(name.trim(), domain)
    } else if (!isPerson(type) && !isSystem(type))
      refuse("elements", `Give "${name}" the type Person or Software System, or put it in a domain.`)
  }
  for (const { from, to, says } of links)
    if (!says?.trim()) refuse("links", `Say what crosses from "${from}" to "${to}" in says.`)
  const crossing = links.some(({ from, to }) => {
    const one = domainOf.get(from.trim())
    const two = domainOf.get(to.trim())
    return one !== undefined && two !== undefined && one !== two
  })
  if (!crossing) refuse("links", `Link two systems in different domains with a labelled flow. ${neighbours}`)
  const systems = [...domainOf.keys()]
  const hub = systems.find((name) => links.every(({ from, to }) => from.trim() === name || to.trim() === name))
  if (systems.length > 2 && links.length > 2 && hub !== undefined)
    refuse("links", `"${hub}" joins every flow, so it is a focal system. ${neighbours}`)
  const limits = form === "poster" ? poster : slide
  const domains = limits.domains
  if (!fits({ size: "auto", estate: "", finding: "", zones, elements, links }, limits)) {
    const larger = form === "poster" ? split : `Use size poster for a larger estate. ${split}`
    refuse(
      "elements",
      `Use up to ${String(domains)} domains with up to ${String(limits.perDomain)} systems each, ${String(limits.outside)} outsiders and ${String(limits.links)} flows. ${larger}`,
    )
  }
  return domainOf
}

function partsOf(elements: readonly System[], domainOf: ReadonlyMap<string, string>): readonly ZonePart[] {
  return elements.map(({ name, layer, type = "", does, owner = "", icon = "" }) => {
    const inside = domainOf.has(name.trim())
    const person = !inside && isPerson(type)
    const ownerLine = inside ? `\n${owner.trim() ? `Owner: ${owner.trim()}` : unowned}` : ""
    return {
      name,
      layer: inside ? layer : "",
      type: person ? "Person" : "Software System",
      technology: "",
      does: `${does.trim()}${ownerLine}`,
      icon,
    }
  })
}

function drawing(input: Input, form: RowsForm, kit: Kit) {
  const domainOf = scope(input, form)
  const v = (name: keyof (typeof sizes)["slide"]) => kit.number(sizes[form][name])
  const icons = v("icons") > 0
  const parts = partsOf(input.elements, domainOf).map((part) => (icons ? part : { ...part, icon: "" }))
  const cut = (_: string, note: string): never => refuse("elements", `${note}. ${split}`)
  const graph = rowsLayout(
    {
      parts,
      zones: input.zones.map(({ name, icon = "" }) => ({ name, icon: icons ? icon : "" })),
      links: input.links,
      limits: { across: 1, cardWidth: v("card.w") },
      gap: {
        column: v("columnGap"),
        row: v("rowGap"),
        people: v("peopleGap"),
        side: v("rowGap"),
        pad: v("pad"),
        labelRoom: v("labelRoom"),
        threeLineLabels: v("threeLineLabels") > 0,
      },
      refuse: form === "poster" ? cut : refuse,
    },
    kit,
  )
  const outside = parts.some(({ layer }) => layer === "")
  const marks = wholeEntries([
    "Dashed frame: business domain",
    ...(outside ? ["Tinted card: system in the estate", "Plain card: outside the estate"] : []),
    ...(graph.icons ? ["Icon: main technology"] : []),
    "Arrow: flow",
  ])
  const key = keyLines(`**Key** · ${marks}`, protocolKey(input.links, true))
  const heading = `${input.estate.trim()} system landscape · ${input.finding.trim()}`
  const width = Math.max(graph.width, kit.number("{sizing.systemLandscape.minimum.w}"))
  const gap = kit.number("{gap.related}")
  const height = Math.ceil(
    graph.height + 2 * gap + kit.labelSize(`**${heading}**`, "body", width).h + kit.labelSize(key, "caption", width).h,
  )
  if (form === "poster") fitPoster({ w: width, h: height }, kit, (note) => refuse("elements", `${note}. ${split}`))
  const region = form === "poster" ? ("{sizing.zonePoster.w}" as const) : ("{layout.region.systemLandscape.w}" as const)
  return { graph, heading, key, width, height, gap, region }
}

export const systemLandscape = defineBlock({
  name: "system-landscape",
  evidence: ["A system and the people or systems outside it"],
  family: "architecture-diagrams",
  checkLines: true,
  layout: "graph",
  purpose: "Show an estate's business domains, the systems each owns and the flows between them.",
  guidance: `List two or more business domains in zones. Put each software system in its owning domain with layer and give it an owner; a blank owner reads "${unowned}". Keep systems whole. Leave layer empty for a Person or an outside system. Link at least two systems in different domains. Use says for what crosses and over for the protocol, and protocolMeaning to explain a protocol in the key. Name a finding the map shows. Size auto uses the slide limits first. ${neighbours}`,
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
          icon: "aws/lambda",
        },
        {
          name: "Shipment tracker",
          type: "Software System",
          layer: "Operations",
          does: "Tracks shipments",
          owner: "Freight team",
          icon: "aws/ecs",
        },
        {
          name: "Warehouse system",
          type: "Software System",
          layer: "Operations",
          does: "Plans picking",
          owner: "Stock team",
          icon: "aws/ec2",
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
      `Use a domain name as each system's layer. Leave layer empty for a Person or an outside system. A blank owner reads "${unowned}".`,
    ),
    links: items(
      ["from", "to", "says", "over"],
      [
        {
          from: "Customer portal",
          to: "Shipment tracker",
          says: "Sends bookings",
          over: "HTTPS",
          protocolMeaning: "secure web",
        },
        { from: "Quote engine", to: "Warehouse system", says: "Sends quotes", over: "HTTPS" },
        {
          from: "Shipment tracker",
          to: "Billing system",
          says: "Sends deliveries",
          over: "Kafka",
          protocolMeaning: "event stream",
        },
        {
          from: "Warehouse system",
          to: "General ledger",
          says: "Sends stock values",
          over: "SFTP",
          protocolMeaning: "secure file transfer",
        },
      ],
      { min: 1, max: poster.links, deferMax: true },
      ["protocolMeaning"],
      "Say what crosses in says and the protocol in over. Use protocolMeaning to explain a protocol in the key.",
    ),
  },
  build: (props, kit) => {
    const { graph, heading, key, width, height, gap, region } = drawing(props, formOf(props) ?? "slide", kit)
    return rowsView(
      {
        name: "System landscape",
        heading,
        headingSize: "small",
        key,
        graph: graph.child,
        width,
        regionWidth: kit.number(region),
        height,
        gap,
        hug: formOf(props) !== "poster",
      },
      kit,
    )
  },
})
