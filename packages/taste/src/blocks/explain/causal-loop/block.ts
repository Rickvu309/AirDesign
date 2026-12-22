import { pastMost, items, text, counts, quote } from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, gridFrame, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat, networkRules } from "../../../families/graphs/index.js"

const rules = counts({ variables: 9, loops: 3, links: 12 })
const rings = counts({ triangle: 3, regularNodes: 8, columns: 3, wideColumns: 4, sharedColumns: 5 })
const advice = "Show the dominant feedback loop on its own slide. Use cause-and-effect for a chain without feedback."
const { refuse, named, joined } = networkRules("causal-loop", advice)
const serviceBacklog = "Service backlog"

type Slot = { readonly row: number; readonly col: number; readonly colSpan?: number }
type Influence = { readonly from: string; readonly to: string; readonly sign: string; readonly delay?: string }
type Link = Influence & { readonly name: string; readonly start: string; readonly end: string; readonly mark: string }
type Variable = { readonly key: string; readonly name: string }
type Loop = {
  readonly id: string
  readonly name: string
  readonly goal: string
  readonly variables: readonly Variable[]
  readonly links: readonly Link[]
}

const pair = (from: string, to: string) => JSON.stringify([from, to])

function routes(
  loops: readonly { readonly name: string; readonly path: string; readonly goal?: string }[],
  links: readonly Influence[],
) {
  const paths = loops.map(({ name, path, goal }) => ({
    name: name.trim(),
    goal: goal?.trim() ?? "",
    steps: path.split("→").map((step) => step.trim()),
  }))
  named("loops", paths)
  for (const { name, steps } of paths) {
    if (steps.length < 2 || new Set(steps).size !== steps.length)
      refuse("loops", `list two or more different variables around ${quote(name)} without repeating the first one`)
  }
  const names = [...new Set(paths.flatMap(({ steps }) => steps))]
  const told = { reads: "one causal loop diagram", fix: "Show the dominant feedback loop on its own slide." }
  pastMost("loops", names.length, rules.variables, { things: "variables", ...told })
  pastMost("loops", loops.length, rules.loops, { things: "loops", ...told })
  pastMost("links", links.length, rules.links, { things: "links", ...told })
  const variables = named(
    "loops",
    names.map((name) => ({ name })),
  )
  const edges = joined(links, variables).map((edge) => {
    const { from, to, sign, delay } = edge
    if (sign !== "+" && sign !== "-" && sign !== "−")
      refuse("links", `give ${quote(from)} to ${quote(to)} a sign of + or −`)
    if (delay !== undefined && delay !== "" && delay !== "delay")
      refuse("links", `use "delay" to mark a delay from ${quote(from)} to ${quote(to)}`)
    return { ...edge, mark: [`**${sign === "-" ? "−" : sign}**`, delay].filter(Boolean).join(" ") }
  })
  const byPair = new Map(edges.map((edge) => [pair(edge.from, edge.to), edge]))
  const tallied = { R: 0, B: 0 }
  const marked = paths.map(({ name, goal, steps }): Loop => {
    const ring = steps.map((from, at) => {
      const to = steps[(at + 1) % steps.length]!
      return (
        byPair.get(pair(from, to)) ??
        refuse("links", `add the signed link from ${quote(from)} to ${quote(to)} to close ${quote(name)}`)
      )
    })
    const polarity = ring.filter(({ sign }) => sign !== "+").length % 2 === 0 ? "R" : "B"
    tallied[polarity] += 1
    return {
      id: `${polarity}${String(tallied[polarity])}`,
      name,
      goal,
      variables: steps.map((step) => variables.get(step)!),
      links: ring,
    }
  })
  const used = new Set(marked.flatMap((loop) => loop.links))
  if (used.size !== edges.length) refuse("links", "include each influence in a named feedback path")
  return marked
}

function inCell(name: string, cell: Slot, ...children: readonly Child[]): LayoutFrame {
  return columnFrame(
    name,
    { cell, sizing: { w: "fill", h: "fill" }, gap: "{space.0}", padding: flat, align: "center-center" },
    children,
  )
}

function variable(kit: Kit, { key, name }: Variable, cell: Slot) {
  return inCell(
    `Variable: ${key}`,
    cell,
    kit.part(
      "header",
      { name: key, text: name, size: "smaller", align: "center" },
      { sizing: { w: "fill", h: "hug", maxW: "{sizing.causalLoop.variable}" } },
    ),
  )
}

function mark(kit: Kit, loop: Loop, cell: Slot) {
  const named = loop.goal ? `${loop.name}\nTarget: ${loop.goal}` : loop.name
  return inCell(
    `Loop: ${loop.id}`,
    cell,
    kit.part("tag", { name: loop.id, text: `**${loop.id}**`, appearance: "inline", align: "center" }),
    kit.part("label", { name: `Loop name: ${loop.id}`, text: named, size: "caption", align: "center" }),
  )
}

function curve(kit: Kit, edge: Link, direction: string, ports: { departure?: string; landing?: string } = {}) {
  return kit.part("cycle-arc", {
    name: edge.name,
    from: edge.start,
    to: edge.end,
    direction,
    label: edge.mark,
    ...ports,
    labelPosition: "near-head",
    ends: "clear",
  })
}

function grid(name: string, columns: number, children: readonly Child[], compact = false): LayoutFrame {
  const inset = compact ? "{space.300}" : "{space.800}"
  return gridFrame(
    name,
    {
      sizing: { w: "fill", h: "fixed" },
      box: originBox(0, "{sizing.causalLoop.ring}"),
      columns: Array.from({ length: columns }, () => ({ fr: 1 })),
      rows: [{ fr: 1 }, { fr: 1 }, { fr: 1 }],
      gap: compact ? "{space.200}" : "{space.300}",
      padding: { t: "{space.300}", r: inset, b: "{space.300}", l: inset },
    },
    children,
  )
}

function ring(kit: Kit, loop: Loop, compact: boolean): LayoutFrame {
  const count = loop.variables.length
  if (count === rings.triangle) {
    const slots: readonly Slot[] = [
      { row: 0, col: 0, colSpan: 2 },
      { row: 2, col: 1 },
      { row: 2, col: 0 },
    ]
    const directions = ["right-down", "down-down", "up-right"]
    return grid(
      `Ring ${loop.id}`,
      2,
      [
        ...loop.variables.map((item, at) => variable(kit, item, slots[at]!)),
        mark(kit, loop, { row: 1, col: 0, colSpan: 2 }),
        ...loop.links.map((edge, at) => curve(kit, edge, directions[at]!)),
      ],
      compact,
    )
  }

  const columns = count > rings.regularNodes ? Math.max(rings.wideColumns, Math.ceil(count / 2) - 1) : rings.columns
  const last = columns - 1
  const rim: readonly Slot[] = [
    ...Array.from({ length: columns }, (_, col) => ({ row: 0, col })),
    { row: 1, col: last },
    ...Array.from({ length: columns }, (_, at) => ({ row: 2, col: last - at })),
    { row: 1, col: 0 },
  ]
  const slots =
    count === 2
      ? [
          { row: 1, col: 0 },
          { row: 1, col: last },
        ]
      : loop.variables.map((_, at) => rim[Math.round((at * rim.length) / count)]!)
  const directions = slots.map(({ row, col }, at) => {
    const next = slots[(at + 1) % count]!
    if (count === 2) return at === 0 ? "up-up" : "down-down"
    if (next.row === row) return row === 0 ? "up-up" : "down-down"
    if (next.col === col) return col === 0 ? "right-right" : "left-left"
    const across = next.col > col ? "right" : "left"
    const vertical = next.row > row ? "down" : "up"
    return row === 1 ? `${vertical}-${across}` : `${across}-${vertical}`
  })
  return grid(
    `Ring ${loop.id}`,
    columns,
    [
      ...loop.variables.map((item, at) => variable(kit, item, slots[at]!)),
      mark(kit, loop, { row: 1, col: 1 }),
      ...loop.links.map((edge, at) => curve(kit, edge, directions[at]!)),
    ],
    compact,
  )
}

function sharedRings(kit: Kit, first: Loop, second: Loop, shared: Variable): LayoutFrame {
  const half = (
    loop: Loop,
    top: Slot,
    bottom: Slot,
    middle: Slot,
    directions: readonly string[],
    landing: string,
  ): Child[] => {
    const at = loop.variables.indexOf(shared)
    const steps = [...loop.variables.slice(at), ...loop.variables.slice(0, at)]
    const links = [...loop.links.slice(at), ...loop.links.slice(0, at)]
    return [
      variable(kit, steps[1]!, top),
      variable(kit, steps[2]!, bottom),
      mark(kit, loop, middle),
      ...links.map((link, index) =>
        curve(kit, link, directions[index]!, {
          ...(index === 0 ? { departure: landing } : {}),
          ...(index === links.length - 1 ? { landing } : {}),
        }),
      ),
    ]
  }
  const right = rings.sharedColumns - 1
  const center = right / 2
  return grid("Shared rings", rings.sharedColumns, [
    variable(kit, shared, { row: 1, col: center }),
    ...half(
      first,
      { row: 0, col: 0 },
      { row: 2, col: 0 },
      { row: 1, col: center - 1 },
      ["up-left", "down", "right-up"],
      "first-third",
    ),
    ...half(
      second,
      { row: 0, col: right },
      { row: 2, col: right },
      { row: 1, col: center + 1 },
      ["up-right", "down", "left-up"],
      "last-third",
    ),
  ])
}

export const causalLoop = defineBlock({
  name: "causal-loop",
  evidence: ["Dependencies or feedback between factors"],
  purpose: "Show what reinforces or balances change through signed feedback loops.",
  guidance:
    'Give each loop a short name and a path of variable names joined by →. List every link including the return to the first variable, with sign "+" or "−". Add delay: "delay" where the effect takes time and goal where a loop acts toward a target. Keep to nine variables and three loops. Two three-variable loops can share one variable; other rings sit side by side.',
  advice,
  layout: "graph",
  minimum: { w: "{sizing.causalLoop.minimum.w}", h: "{sizing.causalLoop.minimum.h}" },
  props: {
    topic: text(`Why a ${serviceBacklog.toLowerCase()} can feed itself`),
    loops: items(
      ["name", "path"],
      [
        { name: "Call spiral", path: `${serviceBacklog} → Status calls → Hours on calls` },
        {
          name: "Staffing",
          path: `${serviceBacklog} → Staffing pressure → Staffed hours`,
          goal: "<40",
        },
      ],
      { min: 1, max: rules.loops, deferMax: true },
      ["goal"],
      advice,
    ),
    links: items(
      ["from", "to", "sign"],
      [
        { from: serviceBacklog, to: "Status calls", sign: "+" },
        { from: "Status calls", to: "Hours on calls", sign: "+" },
        { from: "Hours on calls", to: serviceBacklog, sign: "+" },
        { from: serviceBacklog, to: "Staffing pressure", sign: "+" },
        { from: "Staffing pressure", to: "Staffed hours", sign: "+", delay: "delay" },
        { from: "Staffed hours", to: serviceBacklog, sign: "−" },
      ],
      { min: 1, max: rules.links, deferMax: true },
      ["delay"],
      advice,
    ),
  },
  variants: [],
  build: ({ topic, loops, links }, kit) => {
    if (topic.trim() === "") refuse("topic", "name what the feedback explains")
    const marked = routes(loops, links)
    const [first, second] = marked
    const shared = first!.variables.filter((item) => second?.variables.includes(item))
    const placeTogether =
      marked.length === 2 &&
      first!.variables.length === rings.triangle &&
      second?.variables.length === rings.triangle &&
      shared.length === 1
    const distinct = new Set(marked.flatMap((loop) => loop.variables))
    if (!placeTogether && distinct.size !== marked.reduce((count, loop) => count + loop.variables.length, 0))
      refuse("loops", "share one variable between two three-variable loops, or split overlapping loops")
    const placed = placeTogether
      ? [sharedRings(kit, first!, second!, shared[0]!)]
      : marked.map((loop) => ring(kit, loop, marked.length > 1))
    return columnFrame(
      "Causal loop",
      {
        box: originBox("{layout.region.body.w}", "{layout.region.causalLoop.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.group}",
        padding: flat,
        align: "top-center",
      },
      [
        kit.part("header", { name: "Feedback topic", text: topic, size: "regular", align: "center" }),
        rowFrame(
          "Feedback rings",
          {
            sizing: { w: "fill", h: "hug", maxW: "{sizing.causalLoop.width}" },
            gap: "{gap.group}",
            padding: flat,
            align: "top-center",
          },
          placed,
        ),
        kit.part("label", {
          name: "Feedback key",
          text: "**R** reinforcing loop, **B** balancing loop\n**+** same direction, **−** opposite direction",
          size: "caption",
          align: "center",
          emphasis: "muted",
        }),
      ],
    )
  },
})
