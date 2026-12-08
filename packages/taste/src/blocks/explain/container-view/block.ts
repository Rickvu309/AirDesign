import { BlockPropertyError, counts, filled, items } from "../../../block-props.js"
import type { LayoutFrame } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { rowsLayout, type RowsInput } from "../../../families/rows/rows-layout.js"
import { fitPoster, rowsFormOf, rowsSize, type RowsForm, type RowsSize } from "../../../families/rows/rows-poster.js"
import { keyLines, protocolKey, rowsView } from "../../../families/rows/rows-view.js"

type ContainerInput = Pick<RowsInput, "parts" | "zones" | "links">
type Props = { readonly size: RowsSize; readonly zones: RowsInput["zones"]; readonly elements: RowsInput["parts"] }

const widths = [
  "{sizing.containerView.minimum.w}",
  "{sizing.containerView.twoAcross.w}",
  "{sizing.containerView.threeAcross.w}",
] as const
const limits = counts({ elements: 9, outside: 4, links: 12, denseContainers: 4, slideContainers: 6 })
const poster = counts({ across: 3, rows: 3, elements: 13, links: 14 })
const split = "Split a large system into named subsystem views."
const neighbours =
  "Use component-view for components inside one container. Use architecture for running parts in layers."
const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `container-view: ${note}`)
}

function fitsSlide({ zones, elements }: Props) {
  const system = zones[0]?.name.trim()
  const inside = elements.filter(({ layer }) => layer.trim() === system).length
  return elements.length <= limits.elements && inside <= limits.slideContainers
}

const formOf = (props: Props) => rowsFormOf(props.size, fitsSlide(props))

function scope({ parts, zones, links }: ContainerInput, form: RowsForm, kit: Kit) {
  const system = zones[0]?.name.trim() ?? ""
  if (!system || zones.length !== 1) refuse("zones", `Name exactly one software system boundary. ${neighbours}`)
  const inside = parts.filter(({ layer }) => layer.trim() === system)
  const limit = form === "poster" ? poster.across : kit.number("{sizing.containerView.across}")
  const most = form === "poster" ? poster.across * poster.rows : limit * 2
  if (form === "slide" && parts.length > limits.elements)
    refuse("elements", `Use up to ${String(limits.elements)} elements on a slide. Use size poster for more. ${split}`)
  if (links.length > (form === "poster" ? poster.links : limits.links))
    refuse("links", `Use up to ${String(form === "poster" ? poster.links : limits.links)} links. ${split}`)
  if (inside.length < 2 || inside.length > most) {
    const larger = form === "poster" ? "" : " Use size poster for up to nine."
    refuse("elements", `Put 2 to ${String(most)} containers in "${system}".${larger} ${neighbours} ${split}`)
  }
  for (const { name, type, technology } of inside) {
    if (/\bcomponents?\b|^person$/iu.test(type.trim()))
      refuse("elements", `"${name}" must be a running application or data store. ${neighbours}`)
    if (!technology.trim())
      refuse("elements", `Name the technology for "${name}" or write "Technology undecided". ${neighbours}`)
  }
  const names = new Set(inside.map(({ name }) => name.trim()))
  const outside = parts.filter(({ layer }) => layer.trim() !== system)
  if (outside.length === 0)
    refuse("elements", `Add a person or external system that links directly to a container. ${neighbours}`)
  if (outside.length > limits.outside) refuse("elements", `Use up to four people and external systems. ${split}`)
  for (const { name } of outside) {
    const key = name.trim()
    if (
      !links.some(
        ({ from, to }) =>
          (from.trim() === key && names.has(to.trim())) || (to.trim() === key && names.has(from.trim())),
      )
    )
      refuse("links", `Link "${name}" directly to a container. ${neighbours}`)
  }
  const people = outside.filter(({ type }) => type.trim().toLowerCase() === "person").length
  const compact = form === "slide" && inside.length === limits.denseContainers && people >= 2 && outside.length > people
  return { system, across: compact ? 2 : limit, compact }
}

function keyText(compact: boolean, width: number, kit: Kit, boldHere: boolean) {
  const bold = boldHere ? " · Bold word: protocol" : ""
  if (!compact)
    return `**Key** · Dashed frame: system · Tinted card: container · Plain card: outside system\nArrow: call${bold}`
  const wide = `**Key** · Dashed frame: system · Tinted card: container · Plain card: outside · → Call${bold}`
  return kit.labelSize(wide, "caption").w <= width
    ? wide
    : `**Key** · Dashed system · Tinted container · Plain outsider · → Call${boldHere ? " · Bold: protocol" : ""}`
}

const drawnParts = ({ parts }: ContainerInput, icons: boolean) =>
  parts.map((part) => ({ ...part, icon: icons ? (part.icon ?? "") : "" }))

function drawing(input: ContainerInput, finding: string, form: RowsForm, kit: Kit) {
  const { system, across, compact } = scope(input, form, kit)
  if (form === "poster") return posterDrawing(input, finding, system, kit)
  const protocols = protocolKey(input.links)
  const icons = kit.number("{sizing.containerView.icons}") > 0
  const parts = drawnParts(input, icons)
  const compactKey = compact && protocols !== ""
  const rankGap = kit.tight(
    compactKey ? "{sizing.containerView.glossaryRankGap}" : "{sizing.containerView.denseRankGap}",
  )
  const graph = rowsLayout(
    {
      ...input,
      parts,
      limits: { across, ...(compact ? { cardWidth: kit.number("{sizing.containerView.denseCard.w}") } : {}) },
      gap: {
        column: kit.number(compact ? "{sizing.containerView.denseColumnGap}" : "{sizing.containerView.columnGap}"),
        row: compact ? rankGap : kit.tight("{sizing.containerView.rowGap}"),
        people: compact ? rankGap : kit.tight("{sizing.containerView.peopleGap}"),
        side: kit.number(compact ? "{space.400}" : "{sizing.containerView.sideGap}"),
        ...(compact
          ? { externalColumn: kit.number("{sizing.containerView.denseExternalGap}"), label: kit.number("{space.075}") }
          : {}),
      },
      refuse,
    },
    kit,
  )
  const heading = `${system} container diagram · ${finding.trim()}`
  const width = Math.max(graph.width, kit.number("{sizing.containerView.minimum.w}"))
  const key = keyLines(keyText(compact, width, kit, true), protocols)
  const gap = kit.number(compactKey ? "{space.0}" : compact ? "{space.100}" : "{gap.related}")
  const height = Math.ceil(
    graph.height +
      2 * gap +
      kit.labelSize(`**${heading}**`, compactKey ? "body2" : "body", width).h +
      kit.labelSize(key, "caption", width).h,
  )
  return {
    graph,
    heading,
    key,
    width,
    height,
    gap,
    headingSize: compactKey ? ("smaller" as const) : ("small" as const),
  }
}

function posterDrawing(input: ContainerInput, finding: string, system: string, kit: Kit) {
  const protocols = protocolKey(input.links, true)
  const graph = rowsLayout(
    {
      ...input,
      parts: drawnParts(input, kit.number("{sizing.containerView.poster.icons}") > 0),
      limits: { across: poster.across, cardWidth: kit.number("{sizing.containerView.poster.card.w}") },
      gap: {
        column: kit.number("{sizing.containerView.poster.columnGap}"),
        row: kit.number("{sizing.containerView.poster.rowGap}"),
        people: kit.number("{sizing.containerView.poster.peopleGap}"),
        side: kit.number("{sizing.containerView.poster.sideGap}"),
        wideLabel: kit.number("{sizing.containerView.poster.wideLabel}"),
      },
      refuse: (_, note) => refuse("elements", `${note}. ${split}`),
    },
    kit,
  )
  const heading = `${system} container diagram · ${finding.trim()}`
  const width = graph.width
  const key = keyLines(keyText(false, width, kit, false).replace("\n", " · "), protocols)
  const gap = kit.number("{gap.related}")
  const height = Math.ceil(
    graph.height + 2 * gap + kit.labelSize(`**${heading}**`, "body", width).h + kit.labelSize(key, "caption", width).h,
  )
  fitPoster({ w: width, h: height }, kit, (note) => refuse("elements", `${note}. ${split}`))
  return { graph, heading, key, width, height, gap, headingSize: "small" as const }
}

const inputOf = (values: Props & Pick<RowsInput, "links">) => ({
  parts: values.elements,
  zones: values.zones,
  links: values.links,
})

export const containerView = defineBlock({
  name: "container-view",
  evidence: ["A system and the people or systems outside it"],
  family: "architecture-diagrams",
  checkLines: true,
  layout: "graph",
  purpose: "Show a C4 system's deployable applications, stores and external collaborators.",
  guidance: `Give one system boundary in zones. Match a container's layer to that name. Leave layer empty for a Person or an external software system. Give each container a technology or write "Technology undecided". Link each outsider directly to a container. Use says for the action and over for the protocol. Name a finding the diagram shows. Size auto moves past six containers to the poster, up to nine. ${neighbours}`,
  fitNotes: [
    "List parts in the order the main flow runs. Cards fill each boundary left to right, then wrap; outside parts sit to the right and people above. A link must join cards that sit side by side or one above the other. A link that skips a card, or crosses a wrapped row, is refused with the order to use. Keep `says` to 10 characters or fewer here.",
  ],
  spacing: {
    "sizing.containerView.peopleGap": "{space.600}",
    "sizing.containerView.rowGap": "{space.600}",
    "sizing.containerView.denseRankGap": "{space.600}",
    "sizing.containerView.glossaryRankGap": "{space.600}",
  },
  advice: split,
  formOf,
  bodyWidthAdvice: { field: "elements", note: "Use up to four containers, two per row, on a 4:3 slide." },
  minimum: (values, _form, kit) => {
    const form = formOf(values) ?? "slide"
    const { width, height } = drawing(inputOf(values), values.finding, form, kit)
    if (form === "poster") return { w: width, h: height }
    const named = widths.find((name) => kit.number(name) === width)
    return { w: named ?? width, h: height }
  },
  variants: [],
  props: {
    size: rowsSize(),
    finding: filled("One worker saves every closure"),
    zones: items(["name", "icon"], [{ name: "Trailwatch", icon: "" }], { min: 1, max: 1 }, [], neighbours),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      [
        {
          name: "Ranger app",
          layer: "Trailwatch",
          type: "Web app",
          technology: "React",
          does: "Logs closures",
          icon: "tech/react",
        },
        {
          name: "Closure service",
          layer: "Trailwatch",
          type: "Service",
          technology: "Go",
          does: "Accepts closures",
          icon: "tech/go",
        },
        {
          name: "Closure store",
          layer: "Trailwatch",
          type: "Database",
          technology: "MySQL",
          does: "Holds closures",
          icon: "tech/mysql",
        },
        {
          name: "Alert worker",
          layer: "Trailwatch",
          type: "Worker",
          technology: "Go",
          does: "Saves closures",
          icon: "tech/go",
        },
        { name: "Ranger", layer: "", type: "Person", technology: "", does: "Patrols park" },
        { name: "Dispatcher", layer: "", type: "Person", technology: "", does: "Routes crews" },
        {
          name: "Identity service",
          layer: "",
          type: "Software System",
          technology: "",
          does: "Checks logins",
          icon: "aws/cognito",
        },
        {
          name: "Email relay",
          layer: "",
          type: "Software System",
          technology: "",
          does: "Sends alerts",
          icon: "aws/ses",
        },
      ],
      { min: 2, max: poster.elements, deferMax: true },
      ["icon"],
      `Use the system name as each container's layer. Leave layer empty for outsiders. ${neighbours}`,
    ),
    links: items(
      ["from", "to", "says", "over"],
      [
        { from: "Ranger", to: "Ranger app", says: "Logs closures", over: "HTTPS", protocolMeaning: "secure web" },
        { from: "Dispatcher", to: "Closure service", says: "Reads closures", over: "HTTPS" },
        { from: "Ranger app", to: "Closure service", says: "Posts closures", over: "HTTPS" },
        { from: "Closure service", to: "Alert worker", says: "Runs job", over: "HTTP", protocolMeaning: "web" },
        {
          from: "Alert worker",
          to: "Closure store",
          says: "Saves closures",
          over: "SQL",
          protocolMeaning: "database queries",
        },
        {
          from: "Closure service",
          to: "Identity service",
          says: "Checks logins",
          over: "OpenID Connect",
          protocolMeaning: "login",
        },
        { from: "Alert worker", to: "Email relay", says: "Sends alerts", over: "SMTP", protocolMeaning: "email" },
      ],
      { min: 1, max: poster.links, deferMax: true },
      ["protocolMeaning"],
      "Name the action in says and the protocol in over. Use protocolMeaning to explain a protocol in the key.",
    ),
  },
  build: (values, kit): LayoutFrame => {
    const form = formOf(values) ?? "slide"
    const { graph, heading, key, width, height, gap, headingSize } = drawing(inputOf(values), values.finding, form, kit)
    return rowsView(
      {
        name: "Container view",
        heading,
        headingSize,
        key,
        graph: graph.child,
        width,
        regionWidth: kit.number(form === "poster" ? "{sizing.zonePoster.w}" : "{layout.region.containerView.w}"),
        height,
        gap,
      },
      kit,
    )
  },
})
