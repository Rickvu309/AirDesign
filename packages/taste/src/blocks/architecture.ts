import {
  type NodeId,
  type Theme,
  type TreeNode,
  type Variables,
  doomFromTree,
  layoutProblems,
  measureWith,
  propOf,
  resolveSlide,
} from "@airdesign/doom"

import { BlockPropertyError, type Item, blockRules, items, names } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/definition.js"
import { problemRules } from "../problem-rules.js"
import { defineBlock } from "./definition.js"

const rules = blockRules({ layers: 3, across: 3, elements: 12, links: 12, path: 6, words: 2 })

type Element = Item<"name" | "layer" | "type" | "technology" | "does">
type Link = Item<"from" | "to" | "says" | "over">

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `architecture: ${note}`)
}

const twice = (list: readonly string[]) => list.find((each, at) => list.indexOf(each) !== at)

function layersOf(elements: readonly Element[]): readonly string[] {
  const named = elements.map(({ name }) => name.trim())
  if (named.includes("")) refuse("elements", "name every part")
  const repeated = twice(named)
  if (repeated !== undefined) refuse("elements", `two parts are named "${repeated}"; give each its own name`)
  const layers = [...new Set(elements.map(({ layer }) => layer.trim()))]
  if (layers.includes("")) refuse("elements", "put every part in a layer")
  if (layers.length < 2 || layers.length > rules.layers)
    refuse("elements", `a system takes 2 to ${String(rules.layers)} layers, not ${String(layers.length)}`)
  const crowded = layers.find((layer) => elements.filter((each) => each.layer.trim() === layer).length > rules.across)
  if (crowded !== undefined)
    refuse("elements", `${crowded} holds more than ${String(rules.across)} parts: merge parts, or split the system`)
  const clash = named.find((name) => layers.includes(name))
  if (clash !== undefined) refuse("elements", `"${clash}" names a part and a layer; name the part apart from its layer`)
  return layers
}

function checkLinks(links: readonly Link[], rankOf: ReadonlyMap<string, number>): void {
  const joined = links.map(({ from, to }) => `${from} to ${to}`)
  const repeated = twice(joined)
  if (repeated !== undefined) refuse("links", `${repeated} is linked twice: say both in one label`)
  const both = links.find(({ from, to }) => joined.includes(`${to} to ${from}`))
  if (both !== undefined)
    refuse(
      "links",
      `${both.from} and ${both.to} link both ways: keep the link from the part that calls, and say the reply in its label, such as "Charges cards, gets receipts"`,
    )
  for (const { from, to, says, over } of links) {
    const ranks = [rankOf.get(from), rankOf.get(to)]
    const unknown = [from, to].find((_, at) => ranks[at] === undefined)
    if (unknown !== undefined) refuse("links", `${unknown} is no part: add it to elements, or fix its spelling`)
    if (Math.abs(ranks[0]! - ranks[1]!) !== 1)
      refuse("links", `${from} to ${to} must join neighbouring layers: move a part to the layer next to the other`)
    if (says.trim().split(/\s+/).length < rules.words)
      refuse("links", `${from} to ${to}: say what the link does in two words or more, such as "Places orders"`)
    if (over.trim() === "") refuse("links", `${from} to ${to}: name how it travels, such as HTTPS, SQL or events`)
  }
}

function pathLinks(path: readonly string[], links: readonly Link[]): ReadonlySet<string> {
  const steps = path.slice(1).map((name, at) => `${path[at]!} to ${name}`)
  const linked = new Set(links.map(({ from, to }) => `${from} to ${to}`))
  const missing = steps.find((step) => !linked.has(step))
  if (missing !== undefined)
    refuse("path", `the path takes ${missing}, which no link joins: add the link, or fix the path`)
  return new Set(steps)
}

const estimate = measureWith({})

function fitSystem(tree: TreeNode, theme: Theme, variables: Variables): void {
  const props = typeof tree.props === "object" ? tree.props : {}
  const room = Number(variables["layout.region.body.h"])
  const placed: TreeNode = {
    ...tree,
    props: { ...props, ...(props.box === undefined ? {} : { box: { ...props.box, x: 0, y: 0 } }) },
  }
  const grown = doomFromTree({ theme, size: { w: props.box?.w ?? 0, h: room }, slides: [{ children: [placed] }] })
  const [drawn] = resolveSlide(grown.doom, grown.slides[0]!, estimate)
  const nameOf = (id: NodeId | undefined) => (id === undefined ? undefined : propOf(grown.doom.nodes.get(id), "name"))
  const isLink = (id: NodeId | undefined) => propOf(grown.doom.nodes.get(id as NodeId), "geometry")?.kind === "line"
  const clash = layoutProblems(grown.doom, grown.slides, estimate, problemRules).find(
    (problem) => isLink(problem.node) || ("with" in problem && isLink(problem.with)),
  )
  if (clash !== undefined)
    refuse(
      "links",
      `the labels of ${[clash.node, "with" in clash ? clash.with : undefined].map(nameOf).filter(Boolean).join(" and ")} collide: let fewer links leave or reach one part, or split the system over two slides`,
    )
  if (drawn !== undefined && drawn.box.h > room)
    refuse(
      "elements",
      `the system needs ${String(Math.ceil(drawn.box.h))} px and a slide's body holds ${String(Math.floor(room))} px: shorten the jobs, or split the system over two slides`,
    )
}

function keyOf(kit: Kit, path: boolean): Child {
  const entries = [
    { mark: "line", words: "Call or data flow: what [how]" },
    ...(path ? [{ mark: "path", words: "Path the title follows" }] : []),
    { mark: "group", words: "Layer" },
  ]
  return kit.part("legend", { name: "Key", entries }, { sizing: { w: "fill", h: "hug" } })
}

export const architecture = defineBlock({
  name: "architecture",
  need: "Show how a system is built: its running parts in named layers and the labelled calls between them.",
  guidance:
    "Give each part a type, a technology and its job. Label each link with what it does in two words or more and how it travels. A link joins neighbouring layers in the direction of the call; draw a reply as its own link. Path lists in order the parts the title follows.",
  layout: "graph",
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
    ),
    links: items(
      ["from", "to", "says", "over"],
      [
        { from: "Web shop", to: "Orders API", says: "Places orders", over: "HTTPS" },
        { from: "Mobile app", to: "Orders API", says: "Places orders", over: "HTTPS" },
        { from: "Orders API", to: "Orders DB", says: "Reads and writes orders", over: "SQL" },
        { from: "Orders API", to: "Ledger", says: "Records payments", over: "SQL" },
      ],
      { min: 1, max: rules.links },
    ),
    path: names(["Mobile app", "Orders API", "Ledger"], rules.path),
  },
  variants: [],
  fit: fitSystem,
  build: ({ elements, links, path }, kit) => {
    const layers = layersOf(elements)
    const rankOf = new Map(elements.map(({ name, layer }) => [name, layers.indexOf(layer.trim())]))
    checkLinks(links, rankOf)
    const lit = pathLinks(path, links)
    const bands = layers.map((layer, rank) =>
      kit.part(
        "boundary",
        { name: layer },
        {
          sizing: { w: "fill", h: "hug" },
          graph: { rank },
          children: elements
            .filter((each) => each.layer.trim() === layer)
            .map(({ name, type, technology, does }) =>
              kit.part(
                "node",
                {
                  name,
                  text: name,
                  type,
                  technology,
                  does,
                  size: "detail",
                  align: "center",
                  emphasis: path.includes(name) ? "emphasised" : "default",
                },
                { sizing: { w: "fill", h: "fill", maxW: "{sizing.node}" } },
              ),
            ),
        },
      ),
    )
    const lines = links
      .map(({ from, to, says, over }) => ({ from, to, label: `${says.trim()} [${over.trim()}]` }))
      .toSorted((one, two) => Number(lit.has(`${one.from} to ${one.to}`)) - Number(lit.has(`${two.from} to ${two.to}`)))
      .map(({ from, to, label }) =>
        kit.part("arrow", {
          name: `${from} to ${to}`,
          from,
          to,
          label,
          direction: rankOf.get(to)! > rankOf.get(from)! ? "down" : "up",
          emphasis: lit.has(`${from} to ${to}`) ? "emphasised" : "default",
        }),
      )
    return {
      type: "frame",
      name: "Architecture",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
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
        keyOf(kit, path.length > 1),
      ],
    }
  },
})
