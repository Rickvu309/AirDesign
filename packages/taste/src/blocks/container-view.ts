import { BlockPropertyError, counts, filled, items } from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"
import { rowsLayout, type RowsInput } from "./rows-layout.js"

type ContainerInput = Pick<RowsInput, "parts" | "zones"> & {
  readonly links: readonly (RowsInput["links"][number] & { readonly protocolMeaning?: string })[]
}

const widths = [
  "{sizing.containerView.minimum.w}",
  "{sizing.containerView.twoAcross.w}",
  "{sizing.containerView.threeAcross.w}",
] as const
const limits = counts({ elements: 9, outside: 4, links: 12, denseContainers: 4 })
const split = "Split a large system into named subsystem views."
const neighbours =
  "Use component-view for components inside one container. Use architecture for running parts in layers."
const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `container-view: ${note}`)
}

function scope({ parts, zones, links }: ContainerInput, kit: Kit) {
  const system = zones[0]?.name.trim()
  if (!system || zones.length !== 1) refuse("zones", `Name exactly one software system boundary. ${neighbours}`)
  const inside = parts.filter(({ layer }) => layer.trim() === system)
  const limit = kit.number("{sizing.containerView.across}")
  if (inside.length < 2 || inside.length > limit * 2)
    refuse("elements", `Put 2 to ${String(limit * 2)} containers in "${system}". ${neighbours} ${split}`)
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
  const compact = inside.length === limits.denseContainers && people >= 2 && outside.length > people
  return { system, across: compact ? 2 : limit, compact }
}

function keyText(icons: boolean, compact: boolean, width: number, kit: Kit) {
  const iconKey = icons ? " · Icons: technologies" : ""
  if (!compact)
    return (
      "**Key** · Dashed frame: system · Tinted card: container · Plain card: outside system\n" +
      `Arrow: call [protocol]${iconKey}`
    )
  const wide =
    "**Key** · Dashed frame: system · Tinted card: container · Plain card: outside" + ` · → Call [protocol]${iconKey}`
  return kit.labelSize(wide, "caption").w <= width
    ? wide
    : `**Key** · Dashed system · Tinted container · Plain outsider · → [protocol]${iconKey}`
}

function protocolKey(links: ContainerInput["links"]) {
  const meanings = new Map<string, string>()
  for (const { over, protocolMeaning } of links) {
    const meaning = protocolMeaning?.trim()
    if (meaning) meanings.set(over.trim(), meaning)
  }
  return [...meanings].map(([protocol, meaning]) => `${protocol}: ${meaning}`).join(" · ")
}

function drawing(input: ContainerInput, finding: string, kit: Kit) {
  const { system, across, compact } = scope(input, kit)
  const protocols = protocolKey(input.links)
  const compactKey = compact && protocols !== ""
  const rankGap = kit.number(
    compactKey ? "{sizing.containerView.glossaryRankGap}" : "{sizing.containerView.denseRankGap}",
  )
  const graph = rowsLayout(
    {
      ...input,
      limits: { across, ...(compact ? { cardWidth: kit.number("{sizing.containerView.denseCard.w}") } : {}) },
      gap: {
        column: kit.number(compact ? "{sizing.containerView.denseColumnGap}" : "{sizing.containerView.columnGap}"),
        row: compact ? rankGap : kit.number("{sizing.containerView.rowGap}"),
        people: compact ? rankGap : kit.number("{sizing.containerView.peopleGap}"),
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
  const key = [keyText(graph.icons, compact, width, kit), protocols].filter(Boolean).join("\n")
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

export const containerView = defineBlock({
  name: "container-view",
  need: "explain",
  family: "architecture-diagrams",
  checkLines: true,
  layout: "graph",
  purpose: "Show a C4 system's deployable applications, stores and external collaborators.",
  guidance: `Give one system boundary in zones. Match a container's layer to that name. Leave layer empty for a Person or an external software system. Give each container a technology or write "Technology undecided". Link each outsider directly to a container. Use says for the action and over for the protocol. Name a finding the diagram shows. ${neighbours}`,
  advice: split,
  bodyWidthAdvice: { field: "elements", note: "Use up to four containers, two per row, on a 4:3 slide." },
  minimum: ({ zones, elements, links, finding }, _form, kit) => {
    const { width, height } = drawing({ parts: elements, zones, links }, finding, kit)
    const named = widths.find((name) => kit.number(name) === width)
    return { w: named ?? width, h: height }
  },
  variants: [],
  props: {
    finding: filled("One worker saves every closure"),
    zones: items(["name", "icon"], [{ name: "Trailwatch", icon: "" }], { min: 1, max: 1 }, [], neighbours),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      [
        { name: "Ranger app", layer: "Trailwatch", type: "Web app", technology: "Vue", does: "Logs closures" },
        { name: "Closure service", layer: "Trailwatch", type: "Service", technology: "Go", does: "Accepts closures" },
        { name: "Closure store", layer: "Trailwatch", type: "Database", technology: "MySQL", does: "Holds closures" },
        { name: "Alert worker", layer: "Trailwatch", type: "Worker", technology: "Go", does: "Saves closures" },
        { name: "Ranger", layer: "", type: "Person", technology: "", does: "Patrols park" },
        { name: "Dispatcher", layer: "", type: "Person", technology: "", does: "Routes crews" },
        { name: "Identity service", layer: "", type: "Software System", technology: "", does: "Checks logins" },
        { name: "Email relay", layer: "", type: "Software System", technology: "", does: "Sends alerts" },
      ],
      { min: 2, max: limits.elements },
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
      { min: 1, max: limits.links },
      ["protocolMeaning"],
      "Name the action in says and the protocol in over. Use protocolMeaning to explain a protocol in the key.",
    ),
  },
  build: ({ zones, elements, links, finding }, kit): LayoutFrame => {
    const { graph, heading, key, width, height, gap, headingSize } = drawing(
      { parts: elements, zones, links },
      finding,
      kit,
    )
    return {
      type: "frame",
      name: "Container view",
      props: {
        box: {
          x: 0,
          y: 0,
          w: Math.max(width, kit.number("{layout.region.containerView.w}")),
          h: height,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "column",
          gap,
          padding: { t: 0, r: 0, b: 0, l: 0 },
          align: "center-center",
        },
      },
      children: [
        kit.part(
          "header",
          { name: "Heading", text: heading, size: headingSize, align: "center" },
          { sizing: { w: "fill", h: "hug" } },
        ),
        graph.child,
        kit.part(
          "label",
          { name: "Key", text: key, size: "caption", align: "center" },
          { sizing: { w: "fill", h: "hug" } },
        ),
      ],
    }
  },
})
