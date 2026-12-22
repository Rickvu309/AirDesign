import {
  pastMost,
  BlockPropertyError,
  choice,
  counts,
  filled,
  items,
  quote,
  names,
  advise,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  pathRead,
  stageLayout,
  stageSlide,
  pathLights,
  stageFills,
  stagePosterFills,
} from "../../../families/pipelines/index.js"
import { stagePosterPage } from "../../../families/pipelines/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const parts = [
  {
    name: "orders_raw",
    layer: "Bronze intake",
    type: "Dataset",
    technology: "Amazon S3",
    does: "Raw orders",
    icon: "lucide/database",
  },
  {
    name: "tax_raw",
    layer: "Bronze intake",
    type: "Dataset",
    technology: "Amazon S3",
    does: "Tax events",
    icon: "lucide/database",
  },
  {
    name: "Order schema",
    layer: "Quality checks",
    type: "Job",
    technology: "Glue",
    does: "Checks order fields, joins tax",
    icon: "lucide/list-checks",
  },
  {
    name: "Duplicate removal",
    layer: "Quality checks",
    type: "Job",
    technology: "Glue Spark",
    does: "Drops repeated tax events",
    icon: "lucide/list-filter",
  },
  {
    name: "orders_clean",
    layer: "Silver storage",
    type: "Dataset",
    technology: "Amazon S3",
    does: "Clean orders",
    icon: "lucide/database",
  },
  {
    name: "tax_clean",
    layer: "Silver storage",
    type: "Dataset",
    technology: "Amazon S3",
    does: "Unique tax events",
    icon: "lucide/database",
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
const wish = (field: string, note: string) => advise(field, "block-form", note)

const slide = counts({ stages: 4, across: 3, elements: 12, links: 16 })
const poster = counts({ stages: 5, across: 4, elements: 20, links: 24, zones: 8 })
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
      `${note}. To fit it, split it by stage (after ${quote(String(middle))}, repeating the datasets that cross the cut) or by dataset family, one drawing each`,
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
    wish(
      "elements",
      "lineage reads best with several parts per stage and named datasets (type Dataset) apart from transform jobs (type Job). Add them, or use pipeline for a single source-to-destination route.",
    )
  for (const { name, does } of jobs) {
    if (does.trim() === "")
      wish("elements", `${quote(name)} does not say what it does. Name its schema or quality operation in does.`)
    const reads = flows.some(({ from, to }) => to.trim() === name.trim() && datasets.has(from.trim()))
    const writes = flows.some(({ from, to }) => from.trim() === name.trim() && datasets.has(to.trim()))
    if (!reads || !writes)
      wish("links", `${quote(name)} does not join an input dataset to an output dataset. Link both to show lineage.`)
  }
}

function joins(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  const inputs = (name: string) => flows.filter(({ to }) => to.trim() === name).length
  const joined = new Set(
    elements.filter((part) => !dataset(part) && inputs(part.name.trim()) >= 2).map(({ name }) => name.trim()),
  )
  return ({ to }: ZoneLink) => joined.has(to.trim())
}

function system(
  elements: readonly ZonePart[],
  flows: readonly ZoneLink[],
  width: number,
  kit: Kit,
  path?: readonly string[],
  title = "",
) {
  const most = kit.number("{sizing.dataPipeline.stages}")
  lineage(elements, flows)
  return stageLayout(
    {
      title,
      parts: elements,
      links: flows,
      width,
      limits: {
        most,
        across: kit.number("{sizing.dataPipeline.partsPerStage}"),
      },
      cardStyle: (part) => (dataset(part) ? { tone: "light", emphasis: "emphasised" } : { tone: "quiet" }),
      lights: pathLights(path, elements, joins(elements, flows)),
      refuse,
    },
    kit,
  ).child
}

function posterOf(
  {
    title,
    elements,
    links,
    path,
  }: {
    readonly title: string
    readonly elements: readonly ZonePart[]
    readonly links: readonly ZoneLink[]
    readonly path?: readonly string[] | undefined
  },
  kit: Kit,
) {
  const cut = split(elements)
  const told = { reads: "a poster", fix: "Split it by stage or by dataset family, one drawing each." }
  pastMost("elements", elements.length, poster.elements, { things: "parts", ...told })
  pastMost("links", links.length, poster.links, { things: "links", ...told })
  const zones =
    new Set(elements.map(({ layer }) => layer.trim())).size +
    new Set(elements.flatMap(({ lane }) => (lane?.trim() ? [lane.trim()] : []))).size
  pastMost("elements", zones, poster.zones, { things: "stages and lanes together", ...told })
  return stagePosterPage(
    {
      name: "Data pipeline",
      title,
      parts: elements,
      links,
      limits: { most: poster.stages, across: poster.across },
      cardStyle: (part) => (dataset(part) ? { tone: "light", emphasis: "emphasised" } : { tone: "quiet" }),
      lights: pathLights(path, elements, joins(elements, links)),
      verbs: true,
      terse: true,
      refuse,
      split: cut,
    },
    kit,
  )
}

export const dataPipeline = defineBlock({
  name: "data-pipeline",
  evidence: ["Named datasets and the jobs that transform them by stage"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Trace named datasets and transform jobs across pipeline stages.",
  guidance:
    "Use for dataset lineage through several named parts per stage. List stages in left-to-right order through elements.layer. Set type to Dataset for a named store and Job for a named transform. Give every job a schema or quality operation in does and connect it to an input and an output dataset. Use two words or more in says to name what moves or changes, and use over for how it travels. Use up to three stages on a 4:3 slide and four on a wide slide. Size auto turns a larger flow, up to five stages and 20 parts, into a poster on a wide slide that draws the same tiles and routes on the whole page; keep names and jobs short there. Split a larger flow by stage or dataset family. Forward links join neighbouring stages. Place return links on bottom cards. For a single named source-to-destination route or no named datasets, use pipeline. Write the finding the lineage explains in title. List the parts of the one relationship to light in path, in order, or set path to [] to light none; a path naming no part lights the inputs of a job that joins two datasets.",
  layout: "graph",
  leastWhenNarrow: true,
  fill: (props, kit) =>
    formOf(props) === "poster" ? stagePosterFills(kit) : stageFills(kit, props.elements, props.links, props),
  fitWidth: true,
  formOf,
  minimum: { w: "{sizing.dataPipeline.minimum.w}", h: "{sizing.dataPipeline.minimum.h}" },
  props: {
    size: choice(sizes, "auto"),
    title: filled("Tax events enrich point-of-sale orders"),
    path: names(["orders_raw", "tax_raw", "Order schema", "orders_clean"], { min: 0, max: 6, deferMax: true }),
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
    pathRead(input.path)
    const { title, elements, links } = input
    if (formOf(input) === "poster") {
      lineage(elements, links)
      return posterOf({ title, elements, links, path: input.path }, kit)
    }
    const told = { reads: "a slide", fix: "Use size auto or poster for a larger flow." }
    pastMost("elements", elements.length, slide.elements, { things: "parts", ...told })
    pastMost("links", links.length, slide.links, { things: "links", ...told })
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.dataPipeline.minimum.w}"), width ?? body))
    const child = system(elements, links, w, kit, input.path, title)
    return stageSlide(kit, { name: "Data pipeline", title, child, w })
  },
})
