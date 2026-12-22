import { pastMost, BlockPropertyError, counts, filled, items, names, quote, advise } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { rowsLayout, type RowsInput } from "../../../families/rows/index.js"
import { fitPoster, rowsFormOf, rowsSize, type RowsForm, type RowsSize } from "../../../families/rows/index.js"
import {
  chainFirst,
  graphRoom,
  kindAndTechnology,
  oneRow,
  litPath,
  protocolKey,
  rowsView,
} from "../../../families/rows/index.js"

type ContainerInput = Pick<RowsInput, "parts" | "zones" | "links"> & { readonly path: readonly string[] }
type Props = { readonly size: RowsSize; readonly zones: RowsInput["zones"]; readonly elements: RowsInput["parts"] }

const widths = [
  "{sizing.containerView.minimum.w}",
  "{sizing.containerView.twoAcross.w}",
  "{sizing.containerView.threeAcross.w}",
] as const
const limits = counts({ elements: 9, outside: 4, links: 12, slideContainers: 6 })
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
  const most = form === "poster" ? poster.across * poster.rows : Math.min(limit * 2, limits.slideContainers)
  const told =
    form === "poster"
      ? { reads: "a poster", fix: split }
      : { reads: "a slide", fix: `Use size poster for more. ${split}` }
  const fullest = form === "poster" ? poster : limits
  pastMost("elements", parts.length, fullest.elements, { things: "elements", ...told })
  pastMost("links", links.length, fullest.links, { things: "links", ...told })
  pastMost("elements", inside.length, most, { things: "containers", ...told })
  if (inside.length < 2) refuse("elements", `Put two or more containers in ${quote(system)}. ${neighbours}`)
  for (const { name, type, technology } of inside) {
    if (/\bcomponents?\b|^person$/iu.test(type.trim()))
      refuse("elements", `${quote(name)} must be a running application or data store. ${neighbours}`)
    if (!technology.trim())
      refuse("elements", `Name the technology for ${quote(name)} or write "Technology undecided". ${neighbours}`)
  }
  const names = new Set(inside.map(({ name }) => name.trim()))
  const outside = parts.filter(({ layer }) => layer.trim() !== system)
  if (outside.length === 0)
    advise(
      "elements",
      "block-form",
      "no person or external system shows who the containers serve. Add one that links directly to a container.",
    )
  pastMost("elements", outside.length, limits.outside, { things: "people and external systems", ...told })
  for (const { name } of outside) {
    const key = name.trim()
    if (
      !links.some(
        ({ from, to }) =>
          (from.trim() === key && names.has(to.trim())) || (to.trim() === key && names.has(from.trim())),
      )
    )
      refuse("links", `Link ${quote(name)} directly to a container. ${neighbours}`)
  }
  const row = kit.number("{sizing.rows.row}")
  const lined = form === "slide" ? oneRow(inside, links, row) : undefined
  const chain = lined ?? chainFirst(inside, links)
  const single = lined !== undefined
  return { system, across: single ? inside.length : limit, single, chain }
}

const titled = ({
  zones,
  finding,
}: {
  readonly zones: readonly { readonly name: string }[]
  readonly finding: string
}) => `Container view: ${zones[0]?.name.trim() ?? ""}. ${finding.trim()}`

const drawnParts = ({ parts }: ContainerInput, icons: boolean) =>
  parts.map((part) => ({ ...part, technology: kindAndTechnology(part), icon: icons ? (part.icon ?? "") : "" }))

function drawing(input: ContainerInput, finding: string, form: RowsForm, kit: Kit, fill = 0, tall = 0) {
  const { across, single, chain } = scope(input, form, kit)
  if (form === "poster") return posterDrawing(input, finding, kit, fill)
  const protocols = protocolKey(input.links)
  const icons = kit.number("{sizing.containerView.icons}") > 0
  const parts = drawnParts(
    chain === undefined
      ? input
      : { ...input, parts: [...chain, ...input.parts.filter((part) => !chain.includes(part))] },
    icons,
  )
  const { lit, links } = litPath(input.path, input.links)
  const laid = (room: number | undefined) =>
    rowsLayout(
      {
        ...input,
        links,
        lit,
        fill,
        fillHeight: room,
        parts,
        limits: {
          across,
          cardWidth:
            single && across > 2
              ? Math.min(kit.number("{sizing.containerView.card.w}"), kit.number("{sizing.rows.row.text.w}"))
              : kit.number("{sizing.containerView.card.w}"),
        },
        above: single,
        snake: chain !== undefined,
        upright: single,
        roomy: single,
        gap: {
          column: kit.number("{sizing.containerView.columnGap}"),
          row: kit.tight("{sizing.containerView.rowGap}"),
          people: kit.tight("{sizing.containerView.peopleGap}"),
          side: kit.number("{sizing.containerView.sideGap}"),
        },
        refuse,
      },
      kit,
    )
  const keyed = tall > 0 ? graphRoom(tall, finding, protocols, fill, kit) : undefined
  const first = laid(keyed)
  const bare =
    keyed !== undefined && first.height > keyed && protocols !== "" ? graphRoom(tall, finding, "", fill, kit) : 0
  const second = bare > 0 ? laid(bare) : undefined
  const unkeyed = second !== undefined && second.height <= bare
  const graph = unkeyed ? second : first
  const key = unkeyed ? "" : protocols
  const heading = finding.trim()
  const width = Math.max(graph.width, kit.number("{sizing.containerView.minimum.w}"))
  const gap = kit.number("{gap.related}")
  const height = Math.ceil(
    graph.height +
      kit.labelSize(`**${heading}**`, "body", width).h +
      (key === "" ? gap : 2 * gap + kit.labelSize(key, "caption", width).h),
  )
  return {
    graph,
    heading,
    key,
    width,
    height,
    gap,
    headingSize: "small" as const,
  }
}

function posterDrawing(input: ContainerInput, finding: string, kit: Kit, fill: number) {
  const protocols = protocolKey(input.links)
  const { lit, links } = litPath(input.path, input.links)
  const graph = rowsLayout(
    {
      ...input,
      links,
      lit,
      fill,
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
  const heading = finding.trim()
  const width = graph.width
  const key = protocols
  const gap = kit.number("{gap.related}")
  const height = Math.ceil(
    graph.height +
      kit.labelSize(`**${heading}**`, "body", width).h +
      (key === "" ? gap : 2 * gap + kit.labelSize(key, "caption", width).h),
  )
  fitPoster({ w: width, h: height }, kit, (note) => refuse("elements", `${note}. ${split}`))
  return { graph, heading, key, width, height, gap, headingSize: "small" as const }
}

const inputOf = (values: Props & Pick<RowsInput, "links"> & { readonly path: readonly string[] }) => ({
  parts: values.elements,
  zones: values.zones,
  links: values.links,
  path: values.path,
})

export const containerView = defineBlock({
  name: "container-view",
  evidence: ["A system and the people or systems outside it"],
  family: "architecture-diagrams",
  checkLines: true,
  layout: "graph",
  purpose: "Show a C4 system's deployable applications, stores and external collaborators.",
  guidance: `Give one system boundary in zones. Match a container's layer to that name. Leave layer empty for a Person or an external software system. Give each container a technology or write "Technology undecided". Link each outsider directly to a container. Use says for the action and over for the protocol. Name a finding the diagram shows, and list the parts of the one route it is about in path, in calling order, to light that route. Without a matching path the first link is lit; an empty path lights nothing. Size auto moves past six containers to the poster, up to nine. ${neighbours}`,
  fitNotes: [
    "List parts in the order the main flow runs. Cards fill each boundary left to right, then wrap; outside parts sit to the right and people above. A link must join cards that sit side by side or one above the other. A link that skips a card, or crosses a wrapped row, is refused with the order to use. Keep `says` to 10 characters or fewer here.",
  ],
  spacing: {
    "sizing.containerView.peopleGap": "{space.2000}",
    "sizing.containerView.rowGap": "{space.1200}",
  },
  advice: split,
  formOf,
  bodyWidthAdvice: { field: "elements", note: "Use up to four containers, two per row, on a 4:3 slide." },
  minimum: (values, _form, kit) => {
    const form = formOf(values) ?? "slide"
    const { width, height } = drawing(inputOf(values), titled(values), form, kit)
    if (form === "poster") return { w: width, h: height }
    const named = widths.find((name) => kit.number(name) === width)
    return { w: named ?? width }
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
          name: "Alert worker",
          layer: "Trailwatch",
          type: "Worker",
          technology: "Go",
          does: "Saves closures",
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
        { name: "Ranger", layer: "", type: "Person", technology: "", does: "Patrols park" },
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
        { from: "Ranger", to: "Ranger app", says: "Logs closures", over: "HTTPS" },
        { from: "Ranger app", to: "Closure service", says: "Posts closures", over: "HTTPS" },
        { from: "Closure service", to: "Alert worker", says: "Runs job", over: "HTTP" },
        {
          from: "Alert worker",
          to: "Closure store",
          says: "Saves closures",
          over: "SQL",
        },
        {
          from: "Closure service",
          to: "Identity service",
          says: "Checks logins",
          over: "OpenID Connect",
        },
        { from: "Alert worker", to: "Email relay", says: "Sends alerts", over: "SMTP" },
      ],
      { min: 1, max: poster.links, deferMax: true },
      ["protocolMeaning"],
      "Name the action in says and the protocol in over. Use protocolMeaning to explain a protocol under the diagram.",
    ),
    path: names(["Closure service", "Alert worker", "Closure store"], {
      min: 0,
      max: poster.links + 1,
      deferMax: true,
    }),
  },
  fitWidth: true,
  fitHeight: true,
  build: (values, kit, _form, roomW, roomH): LayoutFrame => {
    const form = formOf(values) ?? "slide"
    const most = kit.number(form === "poster" ? "{sizing.zonePoster.w}" : "{layout.region.containerView.w}")
    const region = Math.min(roomW ?? most, most)
    const { graph, heading, key, width, height, gap, headingSize } = drawing(
      inputOf(values),
      titled(values),
      form,
      kit,
      region,
      form === "poster" ? 0 : (roomH ?? kit.number("{layout.region.body.h}")),
    )
    return rowsView(
      {
        name: "Container view",
        heading,
        headingSize,
        key,
        graph: graph.child,
        width,
        regionWidth: region,
        height,
        gap,
        hug: form !== "poster",
      },
      kit,
    )
  },
})
