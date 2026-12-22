import { pastMost, BlockPropertyError, counts, filled, items, names, quote, advise } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  dfdBox,
  dfdRoles,
  drawDfd,
  tabbedField,
  tabSize,
  type DfdLink,
  type DfdPart,
  onPath,
  resolvedPath,
} from "../../../families/flows/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const advice = "Use threat-model for threats or trust boundaries. Use flowchart for the order of steps."
function refuse(field: string, message: string): never {
  throw new BlockPropertyError(field, `data-flow: ${message}. ${advice}`)
}
const split = "Split the diagram by process, one expansion each."
const flat = { t: 0, r: 0, b: 0, l: 0 }
const limits = counts({ parents: 2, children: 4, counterparts: 2, parts: 10, links: 12 })
const parentNumber = /^[1-9]\d*$/u
const childNumber = /^[1-9]\d*\.[1-9]\d*$/u
type Element = Pick<ZonePart, "name" | "type" | "layer" | "number">
type Link = Pick<ZoneLink, "from" | "to" | "says">
type ProcessLevel = "parent" | "child"
type Part = DfdPart & { readonly layer: ProcessLevel }

const orderElements = [
  { name: "Customer", layer: "parent", type: "entity" },
  { name: "Take order", layer: "parent", type: "process", number: "1" },
  { name: "Fulfil", layer: "parent", type: "process", number: "2" },
  { name: "Warehouse", layer: "parent", type: "entity" },
  { name: "Hold units", layer: "child", type: "process", number: "2.1" },
  { name: "List picks", layer: "child", type: "process", number: "2.2" },
  { name: "Stock ledger", layer: "child", type: "store" },
]
const orderLinks = [
  { from: "Customer", to: "Take order", says: "Order form" },
  { from: "Take order", to: "Fulfil", says: "Line items" },
  { from: "Fulfil", to: "Warehouse", says: "Pick list" },
]
const orderChildLinks = [
  { from: "Take order", to: "Hold units", says: "Line items" },
  { from: "Hold units", to: "List picks", says: "Held units" },
  { from: "Hold units", to: "Stock ledger", says: "Stock hold" },
  { from: "List picks", to: "Warehouse", says: "Pick list" },
]

function partsOf(elements: readonly Element[], expand: string) {
  const parts = new Map<string, Part>()
  const numbers = new Set<string>()
  for (const { name: raw, type: given, layer, number } of elements) {
    const name = raw.trim()
    const type = dfdRoles.find((role) => role === given)
    if (type === undefined) refuse("elements", `set the type of ${quote(name)} to entity, process or store`)
    if (layer !== "parent" && layer !== "child") refuse("elements", `give ${quote(name)} the parent or child layer`)
    if (name === "" || parts.has(name)) refuse("elements", "give every part a unique name")
    if (type === "entity" && layer !== "parent")
      refuse("elements", `name ${quote(name)} as a parent counterpart and reference it on the child flows`)
    if (type === "process") {
      const pattern = layer === "parent" ? parentNumber : childNumber
      if (number === undefined || !pattern.test(number))
        refuse("elements", `number ${quote(name)} as ${layer === "parent" ? "2" : "2.1"}`)
      if (numbers.has(number)) refuse("elements", `process number ${quote(number)} appears twice`)
      numbers.add(number)
    } else if (number !== undefined)
      refuse("elements", `give a process number only to a process, such as ${quote(expand)}`)
    parts.set(name, { name, type, layer, ...(number === undefined ? {} : { number }) })
  }
  const all = [...parts.values()]
  for (const type of dfdRoles)
    if (!all.some((part) => part.type === type))
      advise(
        "elements",
        "block-form",
        `the flow has no ${type}. Include one if data comes from, passes through or rests in it. Use flowchart for the order of steps.`,
      )
  const parent = all.filter(({ layer }) => layer === "parent")
  const child = all.filter(({ layer }) => layer === "child")
  const anchor = parts.get(expand)
  if (anchor?.type !== "process" || anchor.layer !== "parent" || anchor.number === undefined)
    return refuse("expand", "name a numbered parent process to expand")
  const { number } = anchor
  const past = (given: number, most: number, things: string) =>
    pastMost("elements", given, most, { things, reads: "one data flow", fix: split })
  past(parent.filter(({ type }) => type === "process").length, limits.parents, "processes in the parent")
  const children = child.filter(({ type }) => type === "process")
  if (children.length === 0) refuse("elements", "expand the parent process into its child processes")
  if (children.length < 2)
    advise(
      "elements",
      "block-count",
      "1 child process is fewer than the 2 an expansion reads well with. Split it, or leave the expansion out.",
    )
  past(children.length, limits.children, "child processes")
  past(parent.filter(({ type }) => type === "entity").length, limits.counterparts, "external entities")
  past(all.filter(({ type }) => type === "store").length, limits.counterparts, "data stores")
  for (const part of children)
    if (!part.number?.startsWith(`${number}.`))
      refuse("elements", `number ${quote(part.name)} under ${number}, such as ${number}.1`)
  return { parts, parent, child, number }
}

function linksOf(
  raw: readonly Link[],
  field: "links" | "childLinks",
  parts: ReadonlyMap<string, Part>,
  expand: string,
) {
  const connected = new Set<string>()
  return raw.map(({ from: rawFrom, to: rawTo, says: rawSays }): DfdLink => {
    const from = rawFrom.trim()
    const to = rawTo.trim()
    const says = rawSays?.trim().replace(/\s+/gu, " ") ?? ""
    const a = parts.get(from)
    const b = parts.get(to)
    if (a === undefined || b === undefined || from === to)
      return refuse(field, `join two different named parts on ${quote(`${from} → ${to}`)}`)
    if (says === "") refuse(field, `name the payload in says on ${quote(`${from} → ${to}`)}`)
    if (a.type !== "process" && b.type !== "process") refuse(field, `route ${quote(says)} through a process`)
    if (
      field === "links"
        ? a.layer !== "parent" || b.layer !== "parent"
        : (a.layer === "parent" && b.layer === "parent") || from === expand || to === expand
    )
      refuse(field, `${quote(says)} must stay at its diagram level or join a child process to a parent counterpart`)
    const key = JSON.stringify([from, to, says])
    if (connected.has(key)) refuse(field, `${quote(says)} is drawn twice from ${quote(from)} to ${quote(to)}`)
    connected.add(key)
    return { from, to, says }
  })
}

function balance(
  parent: readonly DfdLink[],
  child: readonly DfdLink[],
  counterparts: ReadonlySet<string>,
  expand: string,
) {
  const boundary = (link: DfdLink, incoming: boolean) =>
    JSON.stringify([incoming, incoming ? link.from : link.to, link.says])
  const expected = new Map(
    parent.flatMap((link) =>
      link.to === expand || link.from === expand ? [[boundary(link, link.to === expand), link]] : [],
    ),
  )
  if (expected.size === 0) refuse("links", `give ${quote(expand)} at least one named boundary flow`)
  const extra = []
  for (const link of child) {
    const incoming = counterparts.has(link.from)
    if (!incoming && !counterparts.has(link.to)) continue
    if (!expected.delete(boundary(link, incoming))) extra.push(link.says)
  }
  const missing = [...expected.values()].map(({ from, to, says }) => `${says} (${from} → ${to})`)
  if (missing.length + extra.length > 0)
    refuse(
      "childLinks",
      `unbalanced expansion of ${quote(expand)}${missing.length > 0 ? `; repeat ${missing.join(", ")}` : ""}${extra.length > 0 ? `; reconcile unmatched boundary payloads ${extra.join(", ")}` : ""}`,
    )
}

function unused(parts: readonly DfdPart[], links: readonly DfdLink[], field: string) {
  const used = new Set(links.flatMap(({ from, to }) => [from, to]))
  for (const { name } of parts) if (!used.has(name)) refuse(field, `connect ${quote(name)} with a named flow`)
}

function unsupported(block: string) {
  return {
    type: "an empty list",
    default: [],
    accepts(value: unknown): value is readonly never[] {
      if (Array.isArray(value) && value.length === 0) return true
      return refuse(
        block,
        block === "steps" ? "control steps need a flowchart" : "threats and trust boundaries belong in threat-model",
      )
    },
  }
}

const tierNames = ["body", "body2", "caption", "caption"] as const
type Tier = { readonly scale: number; readonly names: (typeof tierNames)[number] }
const tiersOf = (kit: Kit): readonly Tier[] =>
  [
    1,
    kit.number("{sizing.dataFlow.tier.2}"),
    kit.number("{sizing.dataFlow.tier.3}"),
    kit.number("{sizing.dataFlow.tier.4}"),
  ].map((scale, at) => ({ names: tierNames[at]!, scale }))

const compact = (kit: Kit) => kit.number("{sizing.dataFlow.stacked}") > 0

const minimumHeight = (elements: readonly Element[], kit: Kit) =>
  !compact(kit) &&
  elements.filter(({ layer }) => layer === "child").length > kit.number("{sizing.dataFlow.grid.compactSide}") ** 2
    ? "{sizing.dataFlow.denseHeight}"
    : "{sizing.dataFlow.minimum.h}"

function litFlows(
  path: readonly string[],
  parentLinks: readonly DfdLink[],
  focus: string,
  parts: ReadonlyMap<string, { readonly layer: string }>,
): (link: DfdLink) => boolean {
  if (path.length === 0) return () => false
  const named = resolvedPath(path, parentLinks)
  const ends = new Set(parentLinks.flatMap(({ from, to }) => [from, to]))
  const chosen = named.some((name) => ends.has(name))
    ? parentLinks.filter(onPath(named))
    : parentLinks.filter(({ to }) => to === focus)
  const outer = (link: DfdLink) => (link.to === focus ? link.from : link.from === focus ? link.to : undefined)
  return (link) =>
    chosen.includes(link) ||
    (parts.get(link.from)?.layer === "child" || parts.get(link.to)?.layer === "child"
      ? chosen.some(
          (parent) =>
            parent.says === link.says &&
            outer(parent) !== undefined &&
            (link.from === outer(parent) || link.to === outer(parent)),
        )
      : false)
}

export const dataFlow = defineBlock({
  name: "data-flow",
  evidence: ["Data entities, how their records relate or how they are partitioned"],
  family: "architecture-diagrams",
  checkLines: true,
  layout: "graph",
  purpose: "Trace named data payloads through numbered processes, stores and a balanced child diagram.",
  guidance:
    "Give elements a name, type (entity, process or store), and layer (parent or child). Number parent processes as 1 or 2 and child processes as 2.1 or 2.2 under the parent named in expand. Give links (parent) and childLinks (expansion) from, to and says (the payload). Refer directly to the same parent counterpart in childLinks and repeat every payload and direction at the expanded process. Use short payloads that fit beside their arrows. Show up to two parent processes, four child processes, two external entities and two stores. List the parent parts of the one flow the heading is about in path, in flow order, to light it and its counterpart in the expansion. Without a matching path the flows into the expanded process are lit; an empty path lights nothing.",
  advice,
  minimum: ({ elements }, _, kit) => ({ w: "{sizing.dataFlow.minimum.w}", h: minimumHeight(elements, kit) }),
  props: {
    heading: filled("Orders hold stock and produce pick lists"),
    elements: items(
      ["name", "type", "layer"],
      orderElements,
      { min: 0, max: limits.parts, deferMax: true },
      ["number", "technology", "does", "icon"],
      advice,
    ),
    links: items(["from", "to"], orderLinks, { min: 0, max: limits.links, deferMax: true }, ["says", "over"], advice),
    childLinks: items(
      ["from", "to"],
      orderChildLinks,
      { min: 0, max: limits.links, deferMax: true },
      ["says", "over"],
      advice,
    ),
    expand: filled("Fulfil"),
    path: names(["Fulfil", "Warehouse"], { min: 0, max: limits.parts, deferMax: true }),
    zones: unsupported("zones"),
    threats: unsupported("threats"),
    steps: unsupported("steps"),
  },
  variants: [],
  fitWidth: true,
  build: ({ heading, elements, links, childLinks, expand, path }, kit, _form, roomW) => {
    pastMost("elements", elements.length, limits.parts, { things: "parts", reads: "one data flow", fix: split })
    pastMost("links", links.length, limits.links, { things: "links", reads: "one level", fix: split })
    pastMost("childLinks", childLinks.length, limits.links, { things: "links", reads: "one level", fix: split })
    const focus = expand.trim()
    const { parts, parent, child, number } = partsOf(elements, focus)
    const allParentLinks = linksOf(links, "links", parts, focus)
    const allChildLinks = linksOf(childLinks, "childLinks", parts, focus)
    balance(allParentLinks, allChildLinks, new Set(parent.map(({ name }) => name)), focus)
    unused(parent, allParentLinks, "links")
    unused(child, allChildLinks, "childLinks")
    const roomy =
      compact(kit) ||
      (child.length <= kit.number("{sizing.dataFlow.stackChildren}") &&
        allChildLinks.length <= kit.number("{sizing.dataFlow.stackLinks}"))
    const arrange = (stack: boolean) => {
      const span = Math.max(kit.number("{sizing.dataFlow.minimum.w}"), roomW ?? kit.number("{layout.region.body.w}"))
      const width = stack ? span : Math.floor((span - kit.number("{sizing.dataFlow.panelGap}")) / 2)
      const inset = kit.number("{sizing.dataFlow.panelInset}")
      const gap = kit.number("{sizing.dataFlow.panelGap}")
      const short = kit.number("{sizing.dataFlow.grid.compactSide}")
      const long = kit.number("{sizing.dataFlow.grid.expandedSide}")
      const grids = [
        { columns: short, rows: short },
        { columns: stack ? long : short, rows: stack ? short : long },
      ]
      const parentViews = stack
        ? [{ columns: kit.number("{sizing.dataFlow.grid.parentStrip}"), rows: 1 }, ...grids]
        : grids
      const room =
        kit.number("{layout.region.body.h}") -
        kit.labelSize(`**${heading}**`, "body", width).h -
        kit.number("{sizing.dataFlow.panelChrome}") -
        tabSize("Level 1", "", kit).h -
        2 * inset
      const lit = litFlows(path, allParentLinks, focus, parts)
      const drawn = ({ scale, names }: Tier) => {
        const sized = (reference: `{${string}}`) => Math.round(kit.number(reference) * scale)
        const shared = {
          width: width - inset * 2,
          lit,
          refuse,
          spacing: {
            minimumCellH: sized("{sizing.dataFlow.cell.h}"),
            top: kit.number("{sizing.dataFlow.diagramTop}"),
            entityHeight: Math.round(
              kit.number("{sizing.dataFlow.entityHeight}") * Math.max(scale, kit.number("{sizing.dataFlow.floor}")),
            ),
            cellW: Math.round(
              kit.number("{sizing.dataFlow.cell.w}") * Math.max(scale, kit.number("{sizing.dataFlow.wide}")),
            ),
            gapX: sized("{sizing.dataFlow.gap.x}"),
            gapY: sized("{sizing.dataFlow.gap.y}"),
            labelHeight: kit.number("{sizing.dataFlow.labelHeight}"),
            labelInset: kit.number("{sizing.dataFlow.labelInset}"),
            labelWidth: sized("{sizing.dataFlow.labelWidth}"),
            parallelGap: kit.number("{sizing.dataFlow.parallel}"),
            stub: kit.number("{sizing.dataFlow.stub}"),
            names,
          },
        }
        const overview = drawDfd(kit, {
          ...shared,
          name: "Parent flows",
          parts: parent,
          links: allParentLinks,
          grids: parentViews,
          minRows: stack ? 1 : 2,
        })
        const detail = drawDfd(kit, {
          ...shared,
          name: "Child flows",
          parts: child,
          links: allChildLinks,
          grids,
          reservePorts: true,
          minRows: 2,
        })
        const tall = (drawing: LayoutFrame) => {
          const box = drawing.props?.box
          return typeof box === "object" ? Number(box.h) : 0
        }
        const need = stack
          ? tall(overview.drawing) + tall(detail.drawing) + gap + tabSize("Level 1", "", kit).h + 2 * inset
          : Math.max(tall(overview.drawing), tall(detail.drawing))
        return { overview, detail, fits: need <= room }
      }
      const attempts = tiersOf(kit).map((tier) => () => drawn(tier))
      let chosen: ReturnType<typeof drawn> | undefined
      let failure: unknown
      for (const attempt of attempts) {
        try {
          const made = attempt()
          chosen = made
          if (made.fits) break
        } catch (error) {
          failure = error
        }
      }
      if (chosen === undefined) throw failure
      return { stack, span, width, inset, gap, overview: chosen.overview, detail: chosen.detail, fits: chosen.fits }
    }
    const tried = arrange(roomy)
    const { stack, span, width, inset, gap, overview, detail } =
      roomy && !compact(kit) && !tried.fits ? arrange(false) : tried
    const panel = (name: string, title: string, detailLine: string, drawing: LayoutFrame) => {
      const drawn = drawing.props?.box
      const h = typeof drawn === "object" ? Number(drawn.h) : 0
      const tab = tabSize(title, detailLine, kit).h
      return {
        type: "frame" as const,
        name: `${name} place`,
        props: { box: dfdBox(0, 0, width, tab + h + 2 * inset), sizing: { w: "fixed", h: "fixed" } as const },
        children: [
          tabbedField(
            {
              name,
              label: title,
              detail: detailLine,
              rect: { x: 0, y: 0, w: width, h: tab + h + 2 * inset },
              children: [{ ...drawing, props: { ...drawing.props, box: dfdBox(inset, inset, width - 2 * inset, h) } }],
            },
            kit,
          ),
        ],
      }
    }
    const contentWidth = stack ? width : width * 2 + gap
    return {
      type: "frame",
      name: "Data flow diagram",
      props: {
        box: { ...dfdBox(0, 0, 0, 0), w: span, h: minimumHeight(elements, kit) },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", padding: flat, gap: 0, align: "top-center" },
      },
      children: [
        {
          type: "frame",
          name: "Data flow content",
          props: {
            box: dfdBox(0, 0, contentWidth, 0),
            sizing: { w: "fixed", h: "hug" },
            layout: { mode: "column", padding: flat, gap, align: "top-left" },
          },
          children: [
            kit.part("header", { name: "Heading", text: heading, size: "small" }),
            {
              type: "frame",
              name: "Diagram levels",
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: stack ? "column" : "row", padding: flat, gap, align: "top-left" },
              },
              children: [
                panel("Parent panel", "Level 1", "", overview.drawing),
                panel("Child panel", `Process ${number}`, `${focus}, expanded`, detail.drawing),
              ],
            },
          ],
        },
      ],
    }
  },
})
