import { grownKits } from "../../../families/services/index.js"
import { BlockPropertyError, counts, items, type Property, text, quote } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { shades } from "../../../parts/index.js"
import { checkoutBudget, checkoutHops, checkoutSample, hop, isTime, pathSizes as sizes, type Time } from "./sample.js"
import { defineBlock } from "../../../families/kit/index.js"
import { placed, rowBox, rowFrame, rowPlace, rowRoute, serviceRow } from "../../../families/services/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { longest, twoWords } from "../../../families/pipelines/index.js"
import { checkLinks, layersOf, ranksOf, type ZoneLink, type ZonePart } from "../../../families/zones/index.js"
import { checkPath } from "../../../families/zones/index.js"

type Budget = Time & { readonly allowance?: Time }
type Segment = Time & {
  readonly fill: {
    readonly shade?: (typeof shades)[number]
    readonly emphasis?: "emphasised"
    readonly fill?: "outline"
  }
}

const total: Property<Budget | null> = {
  default: checkoutBudget,
  type: "{ name, ms, allowance? }, with a positive whole millisecond budget and an optional { name, ms } reserve",
  accepts: (value): value is Budget | null =>
    value === null ||
    (isTime(value) &&
      value.ms > 0 &&
      Object.keys(value).every((key) => ["name", "ms", "allowance"].includes(key)) &&
      (!("allowance" in value) || hop.accepts(value.allowance))),
}

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `request-path: ${note}`)
}

const noHops = () => refuse("hops", "no latency data: use dynamic-view")
const noBudget = () => refuse("budget", "message order only: use sequence-diagram")

const spare = counts({ spare: 3 }).spare

const wideSample = (kit: Kit) => kit.number("{sizing.requestPath.hopLimit}") === sizes.most

function systemFor(
  input: {
    readonly elements: readonly ZonePart[]
    readonly links: readonly ZoneLink[]
    readonly hops: readonly Time[]
  },
  kit: Kit,
) {
  if (input.elements.length > 0) return input
  const sample = wideSample(kit) ? checkoutSample.wide : checkoutSample.standard
  return {
    elements: sample.elements,
    links: input.links.length === 0 ? sample.links : input.links,
    hops: input.hops.length === 0 && input.links.length === 0 ? sample.hops : input.hops,
  }
}

const largestOf = (path: readonly string[], timings: ReadonlyMap<string, number>) =>
  path.reduce((best, name) => ((timings.get(name) ?? 0) > (timings.get(best) ?? 0) ? name : best), path[0] ?? "")

const litOf = (path: readonly string[], timings: ReadonlyMap<string, number>, focus: string) => {
  const named = focus.trim()
  if (named === "") return largestOf(path, timings)
  if (named.toLowerCase() === "none") return ""
  return path.includes(named)
    ? named
    : refuse("focus", `light one hop by its name in elements, such as ${quote(path.at(-1) ?? "")}, or none`)
}

function segmentsOf(
  path: readonly string[],
  timings: ReadonlyMap<string, number>,
  plan: Budget,
  largest: string,
): readonly Segment[] {
  const allocations = path.map((name): Segment => ({
    name,
    ms: timings.get(name) ?? noHops(),
    fill: name === largest ? { emphasis: "emphasised" } : { shade: "light" },
  }))
  const used = allocations.reduce((sum, { ms }) => sum + ms, 0) + (plan.allowance?.ms ?? 0)
  if (used > plan.ms) refuse("budget", "hop allocations and the named allowance exceed the budget")
  return [
    ...allocations,
    ...(plan.allowance === undefined ? [] : [{ ...plan.allowance, fill: { shade: "dark" as const } }]),
    ...(used === plan.ms ? [] : [{ name: "Unallocated", ms: plan.ms - used, fill: { fill: "outline" as const } }]),
  ]
}

type Piece = Segment & {
  readonly start: number
  readonly stop: number
  readonly inside: boolean
  readonly words: string
}

function piecesOf(plan: Budget, segments: readonly Segment[], hops: number, largest: string, w: number, kit: Kit) {
  const pad = kit.number("{space.200}")
  let allocated = 0
  return segments.map((piece, at): Piece => {
    const start = w * (allocated / plan.ms)
    allocated += piece.ms
    const stop = w * (allocated / plan.ms)
    const words =
      piece.name === largest && at < hops
        ? `${piece.name} ${String(Math.round((piece.ms / plan.ms) * fixedFacts.percentPerWhole))}%`
        : at < hops
          ? piece.name
          : `${piece.name} ${String(piece.ms)} ms`
    const style = piece.name === largest && at < hops ? "body" : "caption"
    return { ...piece, start, stop, words, inside: kit.labelSize(`**${words}**`, style).w + 2 * pad <= stop - start }
  })
}

function dimensions(elements: readonly ZonePart[], segments: readonly Segment[], plan: Budget, kit: Kit) {
  const width: `{${string}}` =
    elements.length === sizes.least
      ? "{sizing.requestPath.width.two}"
      : elements.length === sizes.sample
        ? "{sizing.requestPath.width.three}"
        : "{sizing.requestPath.width.four}"
  const w = kit.number(width)
  const inset = kit.number("{sizing.requestPath.inset}")
  const compact = elements.length > sizes.sample
  const edge = kit.number("{sizing.requestPath.edge}")
  const centers = elements.map((_, at) =>
    elements.length < 2 ? w / 2 : edge + (at * (w - 2 * edge)) / (elements.length - 1),
  )
  const row = serviceRow(elements, kit, {
    width: w,
    anatomy: compact ? "compact" : "spacious",
    tile: kit.number(compact ? "{sizing.requestPath.tile.compact}" : "{sizing.requestPath.tile}"),
    inset: kit.number(compact ? "{sizing.requestPath.symbolInset.compact}" : "{sizing.requestPath.symbolInset}"),
    centers,
    text: Math.min(2 * edge, (w - 2 * edge) / Math.max(1, elements.length - 1) - kit.number("{space.300}")),
  })
  const top = kit.number("{sizing.requestPath.top}") + kit.number("{space.300}")
  const allocations = kit.number("{sizing.requestPath.allocations}")
  const heading = kit.number("{sizing.requestPath.budgetHeading}")
  const bar = kit.number("{sizing.requestPath.bar}")
  const between = kit.number("{space.100}")
  const leader = kit.number("{space.300}")
  const largest = segments.slice(0, elements.length).find(({ fill }) => fill.emphasis === "emphasised")?.name ?? ""
  const pieces = piecesOf(plan, segments, elements.length, largest, w, kit)
  const outside = pieces.some(({ inside, ms }) => !inside && ms > 0)
  const labelH = Math.ceil(kit.labelSize("Ag", "caption").h)
  const strip = heading + between + bar + (outside ? leader + labelH : 0)
  const stack = top + row.tile + row.h + allocations
  const h = Math.max(stack + strip + inset, kit.number("{sizing.serviceTile.body}"))
  return { row, width, inset, top, allocations, heading, bar, between, leader, labelH, pieces, strip, stack, h }
}

function budgetStrip(plan: Budget, w: number, layout: ReturnType<typeof dimensions>, kit: Kit) {
  const { heading, bar, between, leader, labelH, pieces, strip, h, inset } = layout
  const gap = kit.number("{space.200}")
  const y = h - inset - strip
  const barTop = y + heading + between
  const below = barTop + bar + leader
  const thin = kit.number("{stroke.thin}")
  let next = 0
  const outside = pieces
    .map((piece, at) => ({ piece, at }))
    .filter(({ piece }) => !piece.inside && piece.ms > 0)
    .map(({ piece, at }, index, list) => {
      const wide = Math.ceil(kit.labelSize(piece.words, "caption").w) + gap
      const middle = (piece.start + piece.stop) / 2
      const last = index === list.length - 1 && piece.stop >= w
      const x = last ? w - wide : Math.max(next, Math.min(w - wide, piece.start))
      next = x + wide + gap
      return { piece, at, wide, middle, x }
    })
  return [
    kit.part(
      "label",
      { name: "Budget total", text: `**${plan.name}: ${String(plan.ms)} ms**`, size: "subheading", align: "left" },
      rowPlace(w, heading, 0, y),
    ),
    ...pieces.flatMap((piece, at) =>
      piece.ms === 0
        ? []
        : [
            kit.part(
              "segment",
              {
                name: `Budget segment ${String(at + 1)}`,
                orientation: "horizontal",
                ...piece.fill,
                on: at === 0 ? "zero" : "segment",
              },
              rowPlace(piece.stop - piece.start, bar, piece.start, barTop),
            ),
            ...(piece.inside
              ? [
                  kit.part(
                    "label",
                    {
                      name: `Budget label ${String(at + 1)}`,
                      text: piece.words,
                      size: piece.fill.emphasis === "emphasised" ? "heading-compact" : "small",
                      align: "center",
                      alignV: "center",
                      ...(piece.fill.emphasis === "emphasised" ? { on: "accent" } : {}),
                    },
                    rowPlace(piece.stop - piece.start, bar, piece.start, barTop),
                  ),
                ]
              : []),
          ],
    ),
    ...outside.flatMap(({ piece, at, wide, middle, x }) => [
      placed(
        kit,
        "line",
        {
          name: `Budget leader ${String(at + 1)}`,
          points: [
            [fixedFacts.half, 0],
            [fixedFacts.half, 1],
          ],
          emphasis: "muted",
        },
        { x: middle - thin / 2, y: barTop + bar, w: thin, h: leader - between },
      ),
      kit.part(
        "label",
        { name: `Budget label ${String(at + 1)}`, text: piece.words, size: "caption", align: "left" },
        rowPlace(wide, labelH, x, below),
      ),
    ]),
  ]
}

export const requestPath = defineBlock({
  name: "request-path",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show a request’s hop timings and end-to-end budget.",
  guidance:
    "Order the elements from ingress to data, one per layer. Join consecutive hops with links. Give each hop an allocation in hops using its exact element name and ms. Name the end-to-end budget and any separate transit or post-processing allowance. Wide slides fit four hops and standard slides fit three.",
  layout: "graph",
  props: {
    title: text(""),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      [],
      { min: 0, max: sizes.most },
      ["icon"],
      "For five or more, split the path",
    ),
    links: items(["from", "to", "over"], [], { min: 0, max: 3 }, ["says"]),
    zones: items(["name", "icon"], [], { min: 0, max: 0 }, ["within"]),
    hops: { ...checkoutHops, default: [] as readonly Time[] },
    budget: total,
    focus: text(
      "",
      "the hop to light, by its name in elements; empty lights the largest allocation, none lights nothing",
    ),
  },
  variants: [],
  fill: (_props, kit) =>
    grownKits(kit, [
      "{sizing.requestPath.tile}",
      "{sizing.requestPath.tile.compact}",
      "{sizing.requestPath.symbolInset}",
      "{sizing.requestPath.symbolInset.compact}",
      "{sizing.requestPath.allocations}",
      "{sizing.requestPath.bar}",
      "{sizing.requestPath.top}",
    ]),
  checkInput: (raw) => {
    if (typeof raw !== "object" || raw === null) return
    if (!("elements" in raw || "links" in raw || "hops" in raw || "budget" in raw)) return
    if (!("hops" in raw)) return noHops()
    if (
      Array.isArray(raw.hops) &&
      raw.hops.some((hop: unknown) => typeof hop === "object" && hop !== null && !("ms" in hop))
    )
      noHops()
    if (!("budget" in raw)) noBudget()
  },
  minimum: (input, _form, kit) => {
    const { elements, hops } = systemFor(input, kit)
    const plan = input.budget ?? noBudget()
    const timings = new Map(hops.map(({ name, ms }) => [name, ms]))
    const { width, h } = dimensions(
      elements,
      segmentsOf(
        elements.map(({ name }) => name),
        timings,
        plan,
        litOf(
          elements.map(({ name }) => name),
          timings,
          input.focus,
        ),
      ),
      plan,
      kit,
    )
    return { w: width, h }
  },
  advice: "Use a wide slide or split the path.",
  build: (input, kit) => {
    const { title, budget } = input
    const { elements, links, hops } = systemFor(input, kit)
    const plan = budget ?? noBudget()
    if (elements.length === sizes.most && !wideSample(kit))
      refuse("elements", "four hops need a wide slide; use one or split the path")
    const layers = layersOf(elements, { most: sizes.most, across: 1 }, refuse)
    const ranks = ranksOf(elements, layers)
    const path = elements.map(({ name }) => name)
    checkLinks(
      links.map(({ from, to, over }) => ({ from, to, over })),
      ranks,
      { zoned: true, neighboursOnly: true, refuse },
    )
    checkPath(path, links, refuse)
    const timings = new Map(hops.map(({ name, ms }) => [name, ms]))
    if (path.some((name) => !timings.has(name))) noHops()
    if (hops.length !== path.length) refuse("hops", "give each hop one allocation and use names from elements")
    const lit = litOf(path, timings, input.focus)
    const segments = segmentsOf(path, timings, plan, lit)
    const layout = dimensions(elements, segments, plan, kit)
    const { row, inset, top, allocations, h } = layout
    const lane = row.center(1) - row.center(0) - row.tile
    const room = (label: string) =>
      kit.labelSize(label).w + 2 * kit.number("{space.300}") + kit.number("{space.200}") <= lane
    for (const { from, to, says = "", over } of links) {
      const words = says.trim()
      if (room(words || over.trim())) continue
      const name = `${from} to ${to}`
      const charRoom = longest((length) => room(words.slice(0, length).trim()), words.length)
      const overRoom = longest((length) => room(over.trim().slice(0, length).trim()), over.trim().length)
      refuse(
        "links",
        words === ""
          ? `shorten over ${quote(over.trim())} on ${name} to ${String(overRoom)} characters or fewer so its label fits the lane between cards`
          : `shorten ${quote(words)} on ${name} to ${String(Math.max(twoWords.length, charRoom - spare))} characters or fewer in total, spaces included, such as ${quote(twoWords)}, so its label fits the lane between cards`,
      )
    }
    const figures = top + row.tile + row.h
    const labels = path.map((name, at) => {
      const largest = name === lit
      return kit.part(
        "label",
        {
          name: `Allocation ${row.name(name)}`,
          text: `${String(timings.get(name))} ms`,
          size: largest ? "heading" : "heading-compact",
          ...(largest ? { emphasis: "emphasised" } : {}),
          align: "center",
          alignV: "center",
          figures: "tabular",
        },
        rowPlace(row.text, allocations, row.center(at) - row.text / 2, figures),
      )
    })
    const routes = path.slice(1).map((to, at) => {
      const from = path[at]!
      const link = links.find((each) => each.from === from && each.to === to)!
      return rowRoute(
        kit,
        {
          name: `Hop ${String(at + 1)}`,
          from: row.name(from),
          to: row.name(to),
          direction: "right",
          ...(to === lit ? { emphasis: "emphasised" } : {}),
          label: link.says?.trim() || link.over.trim(),
        },
        [{ axis: "x", at: (row.center(at) + row.center(at + 1)) / 2 }],
        { lit: kit.number("{sizing.requestPath.lit}") },
      )
    })
    const drawing = rowFrame("Request chain", row.w, h - inset, [
      kit.part(
        "label",
        { name: "Scope", text: title.trim() || "Planned latency per hop", size: "subheading", align: "left" },
        rowPlace(row.w, top - kit.number("{space.300}"), 0, 0),
      ),
      ...row.stacks(top, lit === "" ? [] : [lit]),
      ...routes,
      ...labels,
      ...budgetStrip(plan, row.w, layout, kit),
    ])
    return {
      type: "frame",
      name: "Request path",
      props: {
        box: { ...rowBox(0, h), w: "{layout.region.body.w}" },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: 0, padding: { t: 0, l: 0, b: 0, r: 0 }, align: "center-center" },
      },
      children: [drawing],
    } satisfies LayoutFrame
  },
})
