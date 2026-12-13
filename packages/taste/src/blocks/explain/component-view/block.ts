import { BlockPropertyError, counts, filled, type Item, items, names, quote } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { rowsLayout } from "../../../families/rows/index.js"
import { chainFirst, litPath, oneRow, protocolKey, rowsView, sharedTechnology } from "../../../families/rows/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

type Component = Item<"name" | "layer" | "type" | "technology" | "does", "icon" | "provides" | "requires">
type Container = Item<"name" | "icon" | "technology", "does">
type ComponentInput = {
  readonly parts: readonly Component[]
  readonly zones: readonly Container[]
  readonly links: readonly ZoneLink[]
}

const limits = counts({ elements: 10, people: 2, side: 3, links: 12, denseComponents: 4 })
const split = "Split a busy container into component views by responsibility."
const neighbours =
  "Use container-view for the containers of a whole system. Open one container in each view and make a separate component view for every other container."
const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `component-view: ${note}`)
}

const titled = (zones: readonly { readonly name: string }[], finding: string) =>
  `Component view: ${zones[0]?.name.trim() ?? ""}. ${finding.trim()}`

const isPerson = ({ type }: Component) => type.trim().toLowerCase() === "person"
const isComponent = ({ type }: Component) => /\bcomponent\b/iu.test(type)

function scope({ parts, zones, links }: ComponentInput, kit: Kit) {
  if (zones.length === 0) refuse("zones", `Name the one container this view opens. ${neighbours}`)
  if (zones.length > 1) refuse("zones", `Open exactly one container. ${neighbours}`)
  const container = zones[0]!.name.trim()
  if (!container) refuse("zones", `Name the container this view opens. ${neighbours}`)
  if (!zones[0]!.technology.trim())
    refuse("zones", `Name the technology of ${quote(container)} or write "Technology undecided".`)
  const inside = parts.filter(({ layer }) => layer.trim() === container)
  const many = kit.number("{sizing.componentView.across.many}")
  const most = many * 2
  if (inside.length < 2 || inside.length > most)
    refuse("elements", `Put 2 to ${String(most)} components in ${quote(container)}. ${split}`)
  for (const part of inside) {
    const { name, technology } = part
    if (!isComponent(part)) refuse("elements", `${quote(name)} must be a component, such as "Component". ${neighbours}`)
    if (!technology.trim())
      refuse("elements", `Name the technology for ${quote(name)} or write "Technology undecided".`)
  }
  const kept = new Set(inside.map(({ name }) => name.trim()))
  const outside = parts.filter(({ layer }) => layer.trim() !== container)
  const people = outside.filter(isPerson)
  if (people.length > limits.people) refuse("elements", `Use up to two people above the container. ${split}`)
  if (outside.length - people.length > limits.side)
    refuse("elements", `Use up to three neighbouring containers and software systems. ${split}`)
  const outsiders = new Set(outside.map(({ name }) => name.trim()))
  const inner = (name: string) => kept.has(name.trim())
  const crossing = links.filter(({ from, to }) => inner(from) !== inner(to))
  for (const { from, to } of links)
    if (outsiders.has(from.trim()) && outsiders.has(to.trim()))
      refuse(
        "links",
        `Draw only calls that touch a component of ${quote(container)}. Leave ${quote(`${from} to ${to}`)} out.`,
      )
  for (const { name } of outside)
    if (!crossing.some(({ from, to }) => from.trim() === name.trim() || to.trim() === name.trim()))
      refuse("links", `Link ${quote(name)} directly to a component of ${quote(container)}. ${neighbours}`)
  const byName = new Map(inside.map((part) => [part.name.trim(), part]))
  const contract = (call: ZoneLink, end: "from" | "to", field: "provides" | "requires") => {
    const part = byName.get(call[end].trim())
    if (part !== undefined && !part[field]?.trim())
      refuse(
        "elements",
        `Name the interface ${quote(part.name)} ${field === "provides" ? "provides" : "requires"} in ${field} for the call ${quote(`${call.from} to ${call.to}`)}.`,
      )
  }
  for (const call of crossing) {
    contract(call, "to", "provides")
    contract(call, "from", "requires")
  }
  if (outside.length === 0)
    for (const call of links) {
      contract(call, "to", "provides")
    }
  return { container, inside, dense: inside.length > limits.denseComponents }
}

function words(part: Component) {
  const { name, technology, does, provides, requires } = part
  return [name, technology, does, provides ?? "", requires ?? ""].flatMap((line) => line.split(/\s+/u))
}

function slotOf(inside: readonly Component[], dense: boolean, kit: Kit) {
  const inset = kit.number("{sizing.componentView.inset}")
  const widest = Math.max(
    ...inside.flatMap((part) =>
      words(part).map((word, at) =>
        at < part.name.trim().split(/\s+/u).length
          ? kit.labelSize(`**${word}**`, "caption").w
          : kit.labelSize(word, "caption").w,
      ),
    ),
  )
  const short = kit.number(dense ? "{sizing.componentView.slot.short}" : "{sizing.componentView.slot.w}")
  const long = kit.number("{sizing.componentView.slot.long}")
  const need = Math.ceil(widest + 2 * inset)
  if (need <= short) return short
  if (dense || need > long)
    refuse("elements", `Shorten the longest word in a component's text to fit a card, or use up to four components.`)
  return long
}

function ranked<T>(lay: () => T): T | undefined {
  try {
    return lay()
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    return undefined
  }
}

const interfaces = ({ provides, requires }: Component) =>
  [provides?.trim() ? `Provides ${provides.trim()}` : "", requires?.trim() ? `Requires ${requires.trim()}` : ""]
    .filter(Boolean)
    .join(", ")

function drawing(
  input: ComponentInput,
  finding: string,
  path: readonly string[],
  regionWidth: number,
  kit: Kit,
  tall = 0,
) {
  const fill = regionWidth
  const { container, inside, dense } = scope(input, kit)
  const slot = slotOf(inside, dense, kit)
  const row = kit.number("{sizing.rows.row}")
  const lined = oneRow(inside, input.links, row)
  const chain = lined ?? chainFirst(inside, input.links)
  const single = lined !== undefined
  const across = single
    ? inside.length
    : dense
      ? kit.number("{sizing.componentView.across.many}")
      : kit.number("{sizing.componentView.across}")
  const ordered = chain === undefined ? input.parts : [...chain, ...input.parts.filter((part) => !chain.includes(part))]
  const opened = input.zones[0]!
  const icons = kit.number("{sizing.componentView.icons}") > 0
  const shared = sharedTechnology(inside)
  const technologyOf = (part: Component) => {
    const own = part.layer.trim() === container
    const kind = part.type.trim()
    const technology = own && shared !== "" ? "" : part.technology.trim()
    const told = [kind, technology].filter(Boolean).join(", ")
    return [told, own ? interfaces(part) : ""].filter(Boolean).join("\n")
  }
  const loose = kit.tight("{sizing.componentView.peopleGap}")
  const rank =
    single && fill > 0
      ? Math.round(
          kit.labelSize("Ag", "body").h * kit.number("{sizing.componentView.rankLines}") -
            kit.labelSize("Ag", "label").h -
            kit.number("{sizing.rows.fieldInset}"),
        )
      : loose
  const { lit, links } = litPath(path, input.links)
  const laid = (people: number) =>
    rowsLayout(
      {
        parts: ordered.map((part) => ({
          ...part,
          does: part.does.trim(),
          technology: technologyOf(part),
          icon: icons ? (part.icon ?? "") : "",
        })),
        lit,
        fill: regionWidth,
        fillHeight:
          tall > 0
            ? tall -
              kit.labelSize(`**${finding.trim()}**`, "body", fill).h -
              kit.number("{gap.related}") -
              (protocolKey(input.links) === ""
                ? 0
                : kit.number("{gap.related}") + kit.labelSize(protocolKey(input.links), "caption", fill).h)
            : undefined,
        zones: [
          {
            name: container,
            icon: icons ? opened.icon : "",
            does: opened.does?.trim() ?? "",
            kind: [opened.technology.trim(), shared].filter(Boolean).join(", "),
          },
        ],
        links,
        limits: { across, cardWidth: slot },
        gap: {
          column: kit.number("{sizing.componentView.columnGap}"),
          row: kit.tight("{sizing.componentView.rowGap}"),
          people,
          ...(people === rank && rank !== loose ? { most: rank } : {}),
          side: kit.number("{sizing.componentView.sideGap}"),
        },
        above: single,
        snake: chain !== undefined,
        upright: single,
        roomy: single,
        refuse,
      },
      kit,
    )
  const graph = rank === loose ? laid(loose) : (ranked(() => laid(rank)) ?? laid(loose))
  const heading = finding.trim()
  const key = protocolKey(input.links)
  const gap = kit.number("{gap.related}")
  const width = Math.max(graph.width, kit.number("{sizing.componentView.minimum.w}"))
  const room = Math.max(width, regionWidth)
  const height = Math.ceil(
    graph.height +
      kit.labelSize(`**${heading}**`, "body", room).h +
      (key === "" ? gap : 2 * gap + kit.labelSize(key, "caption", room).h),
  )
  return { graph, heading, key, width, height, gap }
}

export const componentView = defineBlock({
  name: "component-view",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  layout: "graph",
  purpose: "Show one container's components, their interfaces and what calls them.",
  guidance: `Give one container in zones, with its technology and its job in does. Match a component's layer to that name. Leave layer empty for a Person, a neighbouring container or an external software system. Write each component's type as "Component" and give it a technology or write "Technology undecided". For every call that crosses the container's edge, put the interface in provides on the component that receives the call and in requires on the component that makes it; the card keeps its does line and adds them. Use says for the action and over for the protocol. Name a finding the diagram shows, and list the parts of the one route it is about in path, in calling order, to light that route. Without a matching path the first link is lit; an empty path lights nothing. ${neighbours}`,
  fitNotes: [
    "List parts in the order the main flow runs. Cards fill each boundary left to right, then wrap; outside parts sit to the right and people above. A link must join cards that sit side by side or one above the other. A link that skips a card, or crosses a wrapped row, is refused with the order to use. Keep `says` to 10 characters or fewer here.",
  ],
  spacing: { "sizing.componentView.peopleGap": "{space.1600}", "sizing.componentView.rowGap": "{space.1200}" },
  advice: split,
  bodyWidthAdvice: {
    field: "elements",
    note: "Shorten component names and interface lines, or use up to four components on a 4:3 slide.",
  },
  minimum: ({ zones, elements, links, finding, path }, _form, kit) => {
    return { w: drawing({ parts: elements, zones, links }, titled(zones, finding), path, 0, kit).width }
  },
  variants: [],
  props: {
    finding: filled("Every order is checked before it is saved"),
    zones: items(
      ["name", "icon", "technology"],
      [
        {
          name: "Order service",
          icon: "tech/spring",
          technology: "Spring Boot",
          does: "Accepts, checks, prices and saves orders",
        },
      ],
      { min: 1, max: 1 },
      ["does"],
      neighbours,
    ),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      [
        {
          name: "Order intake",
          layer: "Order service",
          type: "Component",
          technology: "Java",
          icon: "tech/java",
          does: "Accepts orders",
          provides: "Orders",
        },
        {
          name: "Stock check",
          layer: "Order service",
          type: "Component",
          technology: "Java",
          icon: "tech/java",
          does: "Checks stock",
          provides: "Stock",
        },
        {
          name: "Price rules",
          layer: "Order service",
          type: "Component",
          technology: "Java",
          icon: "tech/java",
          does: "Prices orders",
          provides: "Prices",
        },
        {
          name: "Order store",
          layer: "Order service",
          type: "Component",
          technology: "Java",
          icon: "tech/java",
          does: "Saves orders",
          requires: "Storage",
        },
        {
          name: "Web shop",
          layer: "",
          type: "Container",
          technology: "React",
          does: "Sells online",
          icon: "tech/react",
        },
        {
          name: "Order database",
          layer: "",
          type: "Container",
          technology: "Postgres",
          does: "Holds orders",
          icon: "tech/postgresql",
        },
      ],
      { min: 2, max: limits.elements },
      ["icon", "provides", "requires"],
      `Use the container name as each component's layer. Leave layer empty for outsiders. ${neighbours}`,
    ),
    links: items(
      ["from", "to", "says", "over"],
      [
        { from: "Web shop", to: "Order intake", says: "Places orders", over: "HTTPS" },
        { from: "Order intake", to: "Stock check", says: "Checks stock", over: "Method call" },
        { from: "Stock check", to: "Price rules", says: "Prices orders", over: "Method call" },
        { from: "Price rules", to: "Order store", says: "Saves orders", over: "Method call" },
        {
          from: "Order store",
          to: "Order database",
          says: "Saves orders",
          over: "SQL",
        },
      ],
      { min: 1, max: limits.links },
      ["protocolMeaning"],
      "Name the action in says and the protocol in over. Use protocolMeaning to explain a protocol under the diagram.",
    ),
    path: names(["Stock check", "Price rules", "Order store"], { min: 0, max: limits.links + 1 }),
  },
  fitWidth: true,
  fitHeight: true,
  build: ({ zones, elements, links, finding, path }, kit, _form, roomW, roomH): LayoutFrame => {
    const most = kit.number("{layout.region.componentView.w}")
    const region = Math.min(roomW ?? most, most)
    const { graph, heading, key, width, height, gap } = drawing(
      { parts: elements, zones, links },
      titled(zones, finding),
      path,
      region,
      kit,
      roomH ?? kit.number("{layout.region.body.h}"),
    )
    return rowsView(
      {
        name: "Component view",
        heading,
        headingSize: "small",
        key,
        graph: graph.child,
        width,
        regionWidth: region,
        height,
        gap,
        hug: true,
      },
      kit,
    )
  },
})
