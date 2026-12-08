import { BlockPropertyError, choice, counts, filled, items } from "../../../block-props.js"
import { type LayoutFrame, noPadding } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { linkKey } from "../../../families/labels/card-labels.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { place, posterSizes } from "../../../families/zones/poster-marks.js"
import type { Rect as Box } from "../../../families/zones/poster-routes.js"
import { stageLayout } from "../../../families/pipelines/stage-layout.js"
import { stagePoster } from "../../../families/pipelines/stage-poster.js"
import type { ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"

const parts = [
  {
    name: "orders_raw",
    layer: "Bronze intake",
    type: "Dataset",
    technology: "Amazon S3",
    does: "Raw orders",
    icon: "aws/s3",
  },
  {
    name: "tax_raw",
    layer: "Bronze intake",
    type: "Dataset",
    technology: "Amazon S3",
    does: "Tax events",
    icon: "aws/s3",
  },
  {
    name: "Order schema",
    layer: "Quality checks",
    type: "Job",
    technology: "Glue",
    does: "Enforces order schema",
    icon: "aws/glue",
  },
  {
    name: "Duplicate removal",
    layer: "Quality checks",
    type: "Job",
    technology: "Glue Spark",
    does: "Drops duplicate tax events",
    icon: "tech/spark",
  },
  {
    name: "orders_clean",
    layer: "Silver storage",
    type: "Dataset",
    technology: "Amazon S3",
    does: "Clean orders",
    icon: "aws/s3",
  },
  {
    name: "tax_clean",
    layer: "Silver storage",
    type: "Dataset",
    technology: "Amazon S3",
    does: "Unique tax events",
    icon: "aws/s3",
  },
] satisfies readonly ZonePart[]

const links = [
  { from: "orders_raw", to: "Order schema", says: "Raw orders", over: "S3" },
  { from: "tax_raw", to: "Order schema", says: "Tax events", over: "S3" },
  { from: "tax_raw", to: "Duplicate removal", says: "Tax events", over: "S3" },
  { from: "Order schema", to: "orders_clean", says: "Clean orders", over: "S3" },
  { from: "Duplicate removal", to: "tax_clean", says: "Unique tax events", over: "S3" },
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `data-pipeline: ${note}`)
}

const slide = counts({ stages: 4, across: 3, elements: 12, links: 16 })
const poster = counts({ stages: 5, across: 4, elements: 20, links: 24, zones: 7 })
const sizes = ["auto", "slide", "poster"] as const
type Counts = {
  readonly size: (typeof sizes)[number]
  readonly elements: readonly ZonePart[]
  readonly links: readonly unknown[]
}

function fits({ elements, links }: Counts, limits: typeof slide | typeof poster) {
  const stages = elements.map(({ layer }) => layer.trim())
  return (
    elements.length <= limits.elements &&
    links.length <= limits.links &&
    new Set(stages).size <= limits.stages &&
    stages.every((stage) => stages.filter((name) => name === stage).length <= limits.across)
  )
}

function formOf(input: Counts) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fits(input, slide) ? "poster" : undefined
}

function split(elements: readonly ZonePart[]) {
  const stages = [...new Set(elements.map(({ layer }) => layer.trim()))]
  const middle = stages[Math.floor(stages.length / 2) - 1] ?? stages[0]
  return (field: string, note: string): never =>
    refuse(
      field,
      `${note}. To fit it, split it by stage (after "${String(middle)}", repeating the datasets that cross the cut) or by dataset family, one drawing each`,
    )
}

const dataset = (part: ZonePart) => /^dataset$/i.test(part.type.trim())
const transform = (part: ZonePart) => /^job$/i.test(part.type.trim())

function lineage(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  const stages = new Map<string, number>()
  for (const { layer } of elements) stages.set(layer.trim(), (stages.get(layer.trim()) ?? 0) + 1)
  const stores = elements.filter(dataset)
  const jobs = elements.filter(transform)
  const datasets = new Set(stores.map(({ name }) => name.trim()))
  if (datasets.size < 2 || jobs.length === 0 || [...stages.values()].filter((count) => count > 1).length < 2)
    refuse(
      "elements",
      "show several parts per stage, with named datasets apart from transform jobs. For a single source-to-destination route or no named datasets, use pipeline",
    )
  for (const { name, does } of jobs) {
    if (does.trim() === "") refuse("elements", `name the schema or quality operation performed by ${name}`)
    const reads = flows.some(({ from, to }) => to.trim() === name.trim() && datasets.has(from.trim()))
    const writes = flows.some(({ from, to }) => from.trim() === name.trim() && datasets.has(to.trim()))
    if (!reads || !writes) refuse("links", `connect ${name} to a named input and output dataset to show lineage`)
  }
}

function system(elements: readonly ZonePart[], flows: readonly ZoneLink[], width: number, kit: Kit) {
  const most = kit.number("{sizing.dataPipeline.stages}")
  if (new Set(elements.map(({ layer }) => layer.trim())).size > most)
    refuse("elements", `this format holds up to ${String(most)} stages. Split it across slides`)
  lineage(elements, flows)
  return stageLayout(
    {
      parts: elements,
      links: flows,
      width,
      limits: {
        most,
        across: kit.number("{sizing.dataPipeline.partsPerStage}"),
      },
      cardStyle: (part) => (dataset(part) ? { tone: "light", emphasis: "emphasised" } : { tone: "quiet" }),
      refuse,
    },
    kit,
  ).child
}

function key(kit: Kit, sizing: Parameters<Kit["part"]>[2]) {
  return kit.part(
    "legend",
    {
      name: "Key",
      sampleSize: "diagram",
      entries: [
        { part: "swatch", props: { mark: "group" }, words: "Stage" },
        { part: "arrow", words: linkKey("Lineage: data", "transport") },
      ],
    },
    sizing,
  )
}

function posterKey(kit: Kit, at: Box): LayoutFrame {
  return {
    type: "frame",
    name: "Key row",
    props: { ...place(at), layout: { mode: "row", gap: 0, padding: noPadding, align: "center-right" } },
    children: [
      kit.part(
        "legend",
        {
          name: "Key",
          sampleSize: "diagram",
          entries: [
            { part: "swatch", props: { mark: "group" }, words: "Stage" },
            { part: "arrow", words: "Lineage step, numbered as in Steps" },
          ],
        },
        { sizing: { w: "hug", h: "hug" } },
      ),
    ],
  }
}

function posterOf(
  {
    title,
    elements,
    links,
  }: { readonly title: string; readonly elements: readonly ZonePart[]; readonly links: readonly ZoneLink[] },
  kit: Kit,
) {
  const cut = split(elements)
  const { page, gap } = posterSizes(kit)
  if (kit.number("{layout.slide.w}") < page.w)
    refuse(
      "size",
      "the poster needs a wide slide (16:9). Switch the deck to wide, or use size slide and split the flow",
    )
  if (!fits({ size: "poster", elements, links }, poster))
    cut(
      "size",
      `the poster fits up to ${String(poster.stages)} stages, ${String(poster.across)} parts in a stage and ${String(poster.elements)} parts`,
    )
  const zones =
    new Set(elements.map(({ layer }) => layer.trim())).size +
    new Set(elements.flatMap(({ lane }) => (lane?.trim() ? [lane.trim()] : []))).size
  if (zones > poster.zones) cut("elements", `the poster fits up to ${String(poster.zones)} stages and lanes together`)
  const aligned = {
    box: { x: 0, y: 0, w: page.w, h: 0, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: "hug" },
  } satisfies Parameters<Kit["part"]>[2]
  const heading = kit.part("label", { name: "Finding", text: title, size: "heading", align: "center" }, aligned)
  const titleHeight = Math.ceil(kit.labelSize(title, "heading", page.w).h)
  const room = { x: 0, y: 0, w: page.w, h: page.h - titleHeight - gap }
  const { system, steps } = stagePoster(
    {
      parts: elements,
      links,
      room,
      limits: { most: poster.stages, across: poster.across },
      cardStyle: (part) => (dataset(part) ? { tone: "light", emphasis: "emphasised" } : { tone: "quiet" }),
      refuse,
      split: cut,
      key: (at) => posterKey(kit, at),
    },
    kit,
  )
  return {
    type: "frame",
    name: "Data pipeline",
    props: {
      box: { x: 0, y: 0, w: page.w, h: page.h, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed", minW: page.w, minH: page.h },
      layout: { mode: "column", gap, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-center" },
    },
    children: [
      heading,
      {
        type: "frame",
        name: "Poster",
        props: {
          box: { x: 0, y: 0, w: page.w, h: room.h, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          layout: { mode: "none" },
        },
        children: [system, steps],
      },
    ],
  } as const
}

export const dataPipeline = defineBlock({
  name: "data-pipeline",
  evidence: ["Named datasets and the jobs that transform them by stage"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Trace named datasets and transform jobs across pipeline stages.",
  guidance:
    "Use for dataset lineage through several named parts per stage. List stages in left-to-right order through elements.layer. Set type to Dataset for a named store and Job for a named transform. Give every job a schema or quality operation in does and connect it to an input and an output dataset. Use two words or more in says to name what moves or changes, and use over for how it travels. Use up to three stages on a 4:3 slide and four on a wide slide. Size auto turns a larger flow, up to five stages and 20 parts, into a poster on a wide slide that numbers each link and lists its says in Steps; keep names and jobs short there. Split a larger flow by stage or dataset family. Forward links join neighbouring stages. Place return links on bottom cards. For a single named source-to-destination route or no named datasets, use pipeline. Write the finding the lineage explains in title.",
  layout: "graph",
  fitWidth: true,
  formOf,
  minimum: { w: "{sizing.dataPipeline.minimum.w}", h: "{sizing.dataPipeline.minimum.h}" },
  props: {
    size: choice(sizes, "auto"),
    title: filled("Tax events enrich point-of-sale orders"),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      parts,
      { min: 2, max: poster.elements, deferMax: true },
      ["icon", "lane"],
    ),
    links: items(["from", "to", "says", "over"], links, { min: 1, max: poster.links, deferMax: true }),
  },
  variants: [],
  advice: "Shorten a link label or split the flow by stage or dataset family.",
  build: (input, kit, _form, width) => {
    const { title, elements, links } = input
    if (formOf(input) === "poster") {
      lineage(elements, links)
      return posterOf({ title, elements, links }, kit)
    }
    if (!fits(input, slide)) refuse("size", "use auto or poster for a larger flow")
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.dataPipeline.minimum.w}"), width ?? body))
    const child = system(elements, links, w, kit)
    const columnWidth = child.props.box.w
    const aligned = {
      box: { x: 0, y: 0, w: columnWidth, h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
    } satisfies Parameters<Kit["part"]>[2]
    const h = kit.number("{layout.region.body.h}")
    const heading = kit.part("label", { name: "Finding", text: title, size: "heading", align: "center" }, aligned)
    const legend = key(kit, aligned)
    return {
      type: "frame",
      name: "Data pipeline",
      props: {
        box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false },
        sizing: {
          w: "fixed",
          h: "fixed",
        },
        layout: { mode: "column", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
      },
      children: [heading, child, legend],
    }
  },
})
