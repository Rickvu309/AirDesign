import { pastMost, BlockPropertyError, counts, filled, items, names, quote, advise } from "../../../tree/index.js"
import type { Item } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { rowsLayout, type RowsLink } from "../../../families/rows/index.js"
import { fitPoster, rowsFormOf, rowsSize, type RowsForm, type RowsSize } from "../../../families/rows/index.js"
import { graphRoom, kindAndTechnology, litPath, protocolKey, rowsView } from "../../../families/rows/index.js"
import type { ZonePart } from "../../../families/zones/index.js"

type Lane = Item<"name" | "team", "icon">
type Service = Item<"name" | "layer" | "type" | "technology" | "does", "icon">
type Call = Item<"from" | "to" | "says" | "over" | "kind", "protocolMeaning">
type Input = {
  readonly size: RowsSize
  readonly product: string
  readonly finding: string
  readonly zones: readonly Lane[]
  readonly elements: readonly Service[]
  readonly links: readonly Call[]
  readonly path: readonly string[]
}

const slide = counts({ lanes: 2, links: 8 })
const poster = counts({ lanes: 3, links: 12 })
const kinds = ["call", "event"] as const
const neighbours =
  "Use container-view for runnable parts without owners or call kinds. Use dependency-map for plain prerequisite links."
const split = "Split a larger map by domain, keeping the service and contract names."
const storeType = /\b(database|data store|store|cache|bucket|table|schema|ledger|index)\b/iu
const spineType = /\b(gateway|bus|broker)\b/iu

const sizes = {
  slide: {
    "card.w": "{sizing.microservicesMap.slide.card.w}",
    icons: "{sizing.microservicesMap.slide.icons}",
    labelRoom: "{sizing.microservicesMap.slide.labelRoom}",
    laneGap: "{sizing.microservicesMap.slide.laneGap}",
    pad: "{sizing.microservicesMap.slide.pad}",
    spineGap: "{sizing.microservicesMap.slide.spineGap}",
    storeGap: "{sizing.microservicesMap.slide.storeGap}",
    wideLabel: "{sizing.microservicesMap.slide.wideLabel}",
  },
  poster: {
    "card.w": "{sizing.microservicesMap.poster.card.w}",
    icons: "{sizing.microservicesMap.poster.icons}",
    labelRoom: "{sizing.microservicesMap.poster.labelRoom}",
    laneGap: "{sizing.microservicesMap.poster.laneGap}",
    pad: "{sizing.microservicesMap.poster.pad}",
    spineGap: "{sizing.microservicesMap.poster.spineGap}",
    storeGap: "{sizing.microservicesMap.poster.storeGap}",
    wideLabel: "{sizing.microservicesMap.poster.wideLabel}",
  },
} as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `microservices-map: ${note}`)
}

const fits = ({ zones, links }: Input, limits: typeof slide | typeof poster) =>
  zones.length <= limits.lanes && links.length <= limits.links

const formOf = (input: Input) => rowsFormOf(input.size, fits(input, slide))

function scope({ zones, elements, links }: Input, form: RowsForm, kit: Kit) {
  if (zones.length < 2) refuse("zones", `Give two or more domain lanes, each named with its owning team. ${neighbours}`)
  for (const { name, team } of zones)
    if (!team.trim()) refuse("zones", `Name the team that owns ${quote(name)} in team.`)
  const laneOf = new Map<string, string>()
  for (const { name, layer } of elements) {
    const lane = zones.find((zone) => zone.name.trim() === layer.trim())
    if (lane !== undefined) laneOf.set(name.trim(), lane.name.trim())
  }
  const pairs = zones.map((zone) => {
    const members = elements.filter(({ name }) => laneOf.get(name.trim()) === zone.name.trim())
    const services = members.filter(({ type }) => !storeType.test(type))
    const stores = members.filter(({ type }) => storeType.test(type))
    if (services.length !== 1 || stores.length !== 1)
      refuse(
        "elements",
        `Put one service and the store it owns in ${quote(zone.name)}. A stateless service belongs in container-view. ${split}`,
      )
    return { service: services[0]!, store: stores[0]! }
  })
  const stores = new Set(pairs.map(({ store }) => store.name.trim()))
  const outside = elements.filter(({ name }) => !laneOf.has(name.trim()))
  const gateways = outside.filter(({ type }) => /\bgateway\b/iu.test(type))
  const buses = outside.filter(({ type }) => spineType.test(type) && !/\bgateway\b/iu.test(type))
  if (gateways.length + buses.length === 0 || gateways.length > 1 || buses.length > 1)
    refuse(
      "elements",
      "Add one shared gateway (type Gateway) or event bus (type Message bus), or one of each, outside the lanes.",
    )
  for (const { name, type } of outside)
    if (type.trim().toLowerCase() === "person" && gateways.length === 0)
      refuse(
        "elements",
        `Put ${quote(name)} in front of a gateway, or leave people out of a map with only an event bus.`,
      )
  for (const link of links) {
    if (!(kinds as readonly string[]).includes(link.kind.trim()))
      refuse("links", `Give ${quote(`${link.from} to ${link.to}`)} kind call or event.`)
    if (!link.says?.trim())
      refuse("links", `Name the operation or event on ${quote(`${link.from} to ${link.to}`)} in says.`)
    const store = [link.from.trim(), link.to.trim()].find((end) => stores.has(end))
    if (store !== undefined)
      refuse("links", `Leave ${quote(store)} unlinked. Its lane pairs it with the service that owns it.`)
  }
  if (!links.some(({ kind }) => kind.trim() === "call") || !links.some(({ kind }) => kind.trim() === "event"))
    advise(
      "links",
      "block-form",
      "the map shows only calls or only events. It reads best with at least one synchronous call and one asynchronous event.",
    )
  const spines = [...gateways, ...buses].map(({ name }) => name.trim())
  const reached = new Set(
    links.flatMap(({ from, to }) => {
      const [one, two] = [from.trim(), to.trim()]
      const other = spines.includes(one) ? two : spines.includes(two) ? one : undefined
      const lane = other === undefined ? undefined : laneOf.get(other)
      return lane === undefined ? [] : [lane]
    }),
  )
  if (reached.size < 2)
    advise(
      "links",
      "block-form",
      "the shared gateway or bus reaches fewer than two lanes. Link it to services in two or more.",
    )
  const limits = form === "poster" ? poster : slide
  const lanes = form === "poster" ? limits.lanes : kit.number("{sizing.microservicesMap.lanes}")
  const told =
    form === "poster"
      ? { reads: "a poster", fix: split }
      : { reads: "a slide", fix: `Use size poster for a larger map. ${split}` }
  pastMost("zones", zones.length, lanes, { things: "lanes", ...told })
  pastMost("links", links.length, limits.links, { things: "links", ...told })
  const top = gateways[0]?.name
  const bottom = buses[0]?.name
  const middle = top === undefined && bottom !== undefined && zones.length === 2
  const placed: { readonly top?: string; readonly bottom?: string; readonly middle?: string } = middle
    ? { middle: bottom }
    : { ...(top === undefined ? {} : { top }), ...(bottom === undefined ? {} : { bottom }) }
  return { pairs, spines: placed }
}

function drawing(input: Input, form: RowsForm, kit: Kit, fill = 0, tall = 0) {
  const { pairs, spines } = scope(input, form, kit)
  const lanes = new Map(input.zones.map((zone) => [zone.name.trim(), zone.name.trim()]))
  const v = (name: keyof (typeof sizes)["slide"]) => kit.number(sizes[form][name])
  const icons = v("icons") > 0
  const inLane = (part: Service): ZonePart => ({
    ...part,
    layer: lanes.get(part.layer.trim()) ?? "",
    technology: kindAndTechnology(part, new Set(["service", "store"])),
    icon: icons ? (part.icon ?? "") : "",
  })
  const stacked = spines.middle !== undefined
  const facing = (index: number) => !stacked && (index === 0 || spines.top !== undefined)
  const order = pairs.flatMap(({ service, store }, index) => (facing(index) ? [store, service] : [service, store]))
  const ordered = [...order, ...input.elements.filter((part) => !order.includes(part))].map(inLane)
  const { lit, links } = litPath<RowsLink>(input.path, input.links)
  const cut = (_: string, note: string): never => refuse("elements", `${note}. ${split}`)
  const graph = rowsLayout(
    {
      roomy: true,
      parts: ordered,
      zones: input.zones.map((zone) => ({
        name: zone.name.trim(),
        kind: zone.team.trim(),
        icon: icons ? (zone.icon ?? "") : "",
      })),
      links,
      lit,
      fill,
      fillHeight:
        tall > 0
          ? graphRoom(
              tall - kit.number("{sizing.rows.headRoom}"),
              `${input.product.trim()}: ${input.finding.trim()}`,
              protocolKey(input.links),
              fill,
              kit,
            )
          : undefined,
      limits: { across: stacked ? 1 : 2, cardWidth: v("card.w") },
      upright: !stacked,
      tethers: pairs.map(({ service, store }) => [service.name, store.name] as const),
      spines,
      gap: {
        column: v("storeGap"),
        between: v("laneGap"),
        row: Math.max(v("storeGap"), kit.number("{sizing.microservicesMap.rowLeast}")),
        rowLeast: kit.number("{sizing.microservicesMap.rowLeast}"),
        people: v("spineGap"),
        side: v("storeGap"),
        spine: v("spineGap"),
        pad: v("pad"),
        labelRoom: v("labelRoom"),
        wideLabel: v("wideLabel"),
      },
      refuse: form === "poster" ? cut : refuse,
    },
    kit,
  )
  const key = protocolKey(input.links)
  const heading = `${input.product.trim()}: ${input.finding.trim()}`
  const width = Math.max(graph.width, kit.number("{sizing.microservicesMap.minimum.w}"))
  const gap = kit.number("{gap.related}")
  const height = Math.ceil(
    graph.height +
      kit.labelSize(`**${heading}**`, "body", width).h +
      (key === "" ? gap : 2 * gap + kit.labelSize(key, "caption", width).h),
  )
  if (form === "poster") fitPoster({ w: width, h: height }, kit, (note) => refuse("elements", `${note}. ${split}`))
  return { graph, heading, key, width, height, gap }
}

export const microservicesMap = defineBlock({
  name: "microservices-map",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  layout: "graph",
  purpose: "Show one product's services in team lanes, their stores, calls and events.",
  guidance: `Give each domain lane a name and its owning team in zones. Put one service and the store it owns in each lane with layer; the lane pairs them, so leave the store unlinked. Add one shared gateway (type Gateway) or event bus (type Message bus) with layer empty, linked to services in two or more lanes. Give every link kind call or event, the operation or event contract in says and the protocol in over. Use protocolMeaning to explain a protocol under the map. Name a finding the map shows, and list the parts of the one route it is about in path, in calling order, to light that route. Without a matching path the first link is lit; an empty path lights nothing. Size auto uses the slide limits first. ${neighbours}`,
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
    product: filled("Basketful"),
    finding: filled("Orders hear of payments only through the bus"),
    zones: items(
      ["name", "team"],
      [
        { name: "Payments", team: "Money team" },
        { name: "Ordering", team: "Checkout team" },
      ],
      { min: 2, max: poster.lanes, deferMax: true },
      ["icon"],
      neighbours,
    ),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      [
        {
          name: "Order service",
          layer: "Ordering",
          type: "Service",
          technology: "Go",
          does: "Takes orders",
          icon: "tech/go",
        },
        {
          name: "Order store",
          layer: "Ordering",
          type: "Store",
          technology: "Aurora",
          does: "Holds orders",
          icon: "aws/aurora",
        },
        {
          name: "Charges",
          layer: "Payments",
          type: "Service",
          technology: "Java",
          does: "Charges cards",
          icon: "tech/java",
        },
        {
          name: "Ledger",
          layer: "Payments",
          type: "Store",
          technology: "MySQL",
          does: "Holds charges",
          icon: "tech/mysql",
        },
        {
          name: "Event bus",
          layer: "",
          type: "Message bus",
          technology: "Kafka",
          does: "Carries payment events",
          icon: "tech/kafka",
        },
      ],
      { min: 5, max: 2 * poster.lanes + 3, deferMax: true },
      ["icon"],
      "Use a lane name as layer for a service and its store. Leave layer empty for the gateway or bus.",
    ),
    links: items(
      ["from", "to", "says", "over", "kind"],
      [
        {
          from: "Order service",
          to: "Charges",
          says: "Calls /charges",
          over: "HTTPS",
          kind: "call",
        },
        {
          from: "Charges",
          to: "Event bus",
          says: "Publishes PaymentMade",
          over: "Kafka",
          kind: "event",
        },
        { from: "Event bus", to: "Order service", says: "Delivers PaymentMade", over: "Kafka", kind: "event" },
      ],
      { min: 2, max: poster.links, deferMax: true, least: 1 },
      ["protocolMeaning"],
      "Set kind to call or event. Name the operation or event in says and the protocol in over. Leave stores unlinked.",
    ),
    path: names(["Charges", "Event bus", "Order service"], { min: 0, max: poster.links + 1, deferMax: true }),
  },
  fitWidth: true,
  fitHeight: true,
  build: (props, kit, _form, roomW, roomH) => {
    const form = formOf(props) ?? "slide"
    const most = kit.number(form === "poster" ? "{sizing.zonePoster.w}" : "{layout.region.microservicesMap.w}")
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
        name: "Microservices map",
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
