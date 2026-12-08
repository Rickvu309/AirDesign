import { BlockPropertyError, counts, items, type Property, text } from "../../../block-props.js"
import type { LayoutFrame } from "../../../block-tree.js"
import { joinNumberUnits } from "../../../number-units.js"
import type { Kit } from "../../../parts/define-part.js"
import { shades } from "../../../parts/segment.js"
import { checkoutBudget, checkoutHops, checkoutSample, hop, isTime, pathSizes as sizes, type Time } from "./sample.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { rowBox, rowFrame, rowPlace, rowRoute, serviceRow } from "../../../families/services/service-row.js"
import { longest, twoWords } from "../../../families/pipelines/stage-wires.js"
import { checkLinks, layersOf, ranksOf, type ZoneLink, type ZonePart } from "../../../families/zones/zone-layout.js"
import { checkPath } from "../../../families/zones/zone-path.js"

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

const columns = counts({ key: 3 }).key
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

function segmentsOf(path: readonly string[], timings: ReadonlyMap<string, number>, plan: Budget): readonly Segment[] {
  const allocations = path.map((name, at): Segment => ({
    name,
    ms: timings.get(name) ?? noHops(),
    fill: { shade: shades[at]! },
  }))
  const used = allocations.reduce((sum, { ms }) => sum + ms, 0) + (plan.allowance?.ms ?? 0)
  if (used > plan.ms) refuse("budget", "hop allocations and the named allowance exceed the budget")
  return [
    ...allocations,
    ...(plan.allowance === undefined ? [] : [{ ...plan.allowance, fill: { emphasis: "emphasised" as const } }]),
    ...(used === plan.ms ? [] : [{ name: "Unallocated", ms: plan.ms - used, fill: { fill: "outline" as const } }]),
  ]
}

const keyWords = ({ name, ms }: Segment) => joinNumberUnits(`${name} · ${String(ms)} ms`)

function dimensions(elements: readonly ZonePart[], segments: readonly Segment[], kit: Kit) {
  const width: `{${string}}` =
    elements.length === sizes.least
      ? "{sizing.requestPath.width.two}"
      : elements.length === sizes.sample
        ? "{sizing.requestPath.width.three}"
        : "{sizing.requestPath.width.four}"
  const w = kit.number(width)
  const inset = kit.number("{sizing.requestPath.inset}")
  const gap = (w - 2 * inset - elements.length * kit.number("{sizing.serviceCard.w}")) / (elements.length - 1)
  const row = serviceRow(elements, gap, kit)
  const top = kit.number("{sizing.requestPath.top}")
  const allocations = kit.number("{sizing.requestPath.allocations}")
  const heading = kit.number("{sizing.requestPath.budgetHeading}")
  const bar = kit.number("{sizing.requestPath.bar}")
  const between = kit.number("{space.100}")
  const swatch = kit.number("{sizing.requestPath.swatch}")
  const cell = row.w / Math.min(segments.length, columns)
  const labelWidth = cell - swatch - 2 * between
  const heights = []
  for (let at = 0; at < segments.length; at += columns) {
    heights.push(
      Math.max(
        swatch,
        ...segments.slice(at, at + columns).map((piece) => kit.labelSize(keyWords(piece), "caption", labelWidth).h),
      ),
    )
  }
  let keyEnd = 0
  const keyRows = heights.map((h) => {
    const y = keyEnd
    keyEnd += h + between
    return { y, h }
  })
  const strip = heading + bar + between + keyEnd
  return {
    row,
    width,
    gap,
    inset,
    top,
    allocations,
    heading,
    bar,
    between,
    swatch,
    cell,
    labelWidth,
    keyRows,
    h: top + row.cardH + allocations + strip + inset,
  }
}

function budgetStrip(
  plan: Budget,
  segments: readonly Segment[],
  w: number,
  layout: ReturnType<typeof dimensions>,
  kit: Kit,
) {
  const { top, row, allocations, heading, bar, between, swatch, cell, labelWidth, keyRows } = layout
  const y = top + row.cardH + allocations
  const barTop = y + heading + between
  const keyTop = barTop + bar + between
  let allocated = 0
  return [
    kit.part(
      "label",
      {
        name: "Budget total",
        text: `**${plan.name} · ${String(plan.ms)} ms**`,
        size: "subheading",
        align: "center",
      },
      rowPlace(w, heading, 0, y),
    ),
    ...segments.flatMap((piece, at) => {
      const { ms, fill } = piece
      const start = w * (allocated / plan.ms)
      allocated += ms
      const stop = w * (allocated / plan.ms)
      const x = (at % columns) * cell
      const keyRow = keyRows[Math.floor(at / columns)]!
      const labelY = keyTop + keyRow.y
      return [
        ...(ms === 0
          ? []
          : [
              kit.part(
                "segment",
                {
                  name: `Budget segment ${String(at + 1)}`,
                  orientation: "horizontal",
                  ...fill,
                  on: at === 0 ? "zero" : "segment",
                },
                rowPlace(stop - start, bar, start, barTop),
              ),
            ]),
        kit.part(
          "segment",
          {
            name: `Budget key mark ${String(at + 1)}`,
            orientation: "horizontal",
            ...fill,
          },
          rowPlace(swatch, swatch, x, labelY + (keyRow.h - swatch) / 2),
        ),
        kit.part(
          "label",
          {
            name: `Budget key label ${String(at + 1)}`,
            text: keyWords(piece),
            size: "caption",
          },
          rowPlace(labelWidth, keyRow.h, x + swatch + between, labelY),
        ),
      ]
    }),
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
  },
  variants: [],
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
      ),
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
    const segments = segmentsOf(path, timings, plan)
    const layout = dimensions(elements, segments, kit)
    const { row, gap, inset, top, allocations, h } = layout
    const room = (label: string) => kit.labelSize(label).w + 2 * kit.number("{space.150}") <= gap
    for (const { from, to, says = "", over } of links) {
      const words = says.trim()
      if (room(words || over.trim())) continue
      const name = `${from} to ${to}`
      const charRoom = longest((length) => room(words.slice(0, length).trim()), words.length)
      const overRoom = longest((length) => room(over.trim().slice(0, length).trim()), over.trim().length)
      refuse(
        "links",
        words === ""
          ? `shorten over "${over.trim()}" on ${name} to ${String(overRoom)} characters or fewer so its label fits the lane between cards`
          : `shorten "${words}" on ${name} to ${String(Math.max(twoWords.length, charRoom - spare))} characters or fewer in total, spaces included, such as "${twoWords}", so its label fits the lane between cards`,
      )
    }
    const labels = path.map((name, at) =>
      kit.part(
        "label",
        {
          name: `Allocation ${row.name(name)}`,
          text: `${String(timings.get(name))} ms`,
          size: "heading-compact",
          align: "center",
          alignV: "center",
          figures: "tabular",
        },
        rowPlace(row.cardW, allocations, row.x(at), top + row.cardH),
      ),
    )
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
          label: link.says?.trim() || link.over.trim(),
        },
        [{ axis: "x", at: row.x(at) + row.cardW + gap / 2 }],
      )
    })
    const drawing = rowFrame("Request chain", row.w, h - inset, [
      kit.part(
        "label",
        { name: "Scope", text: title.trim() || "Planned latency per hop", size: "heading-compact", align: "center" },
        rowPlace(row.w, top, 0, 0),
      ),
      ...row.cards(top),
      ...routes,
      ...labels,
      ...budgetStrip(plan, segments, row.w, layout, kit),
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
