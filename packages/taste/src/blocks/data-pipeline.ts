import { BlockPropertyError, filled, items } from "../block-props.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"
import { stageLayout } from "./stage-layout.js"
import type { ZonePart } from "./zone-layout.js"
import type { ZoneLink } from "./zone-links.js"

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

const dataset = (part: ZonePart) => /^dataset$/i.test(part.type.trim())
const transform = (part: ZonePart) => /^job$/i.test(part.type.trim())

function system(elements: readonly ZonePart[], flows: readonly ZoneLink[], width: number, kit: Kit) {
  const stages = new Map<string, number>()
  for (const { layer } of elements) stages.set(layer.trim(), (stages.get(layer.trim()) ?? 0) + 1)
  const most = kit.number("{sizing.dataPipeline.stages}")
  if (stages.size > most) refuse("elements", `this format holds up to ${String(most)} stages. Split it across slides`)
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

export const dataPipeline = defineBlock({
  name: "data-pipeline",
  need: "explain",
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Trace named datasets and transform jobs across pipeline stages.",
  guidance:
    "Use for dataset lineage through several named parts per stage. List stages in left-to-right order through elements.layer. Set type to Dataset for a named store and Job for a named transform. Give every job a schema or quality operation in does and connect it to an input and an output dataset. Use two words or more in says to name what moves or changes, and use over for how it travels. Use up to three stages on a 4:3 slide and four on a wide slide. Split a larger flow across slides. Forward links join neighbouring stages. Place return links on bottom cards. For a single named source-to-destination route or no named datasets, use pipeline. Write the finding the lineage explains in title.",
  layout: "graph",
  fitWidth: true,
  minimum: { w: "{sizing.dataPipeline.minimum.w}", h: "{sizing.dataPipeline.minimum.h}" },
  props: {
    title: filled("Tax events enrich point-of-sale orders"),
    elements: items(["name", "layer", "type", "technology", "does"], parts, { min: 2, max: 12 }, ["icon", "lane"]),
    links: items(["from", "to", "says", "over"], links, { min: 1, max: 16 }),
  },
  variants: [],
  advice: "Shorten a link label or split the flow by stage or dataset family.",
  build: ({ title, elements, links }, kit, _form, width) => {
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
    const key = kit.part(
      "legend",
      {
        name: "Key",
        sampleSize: "diagram",
        entries: [
          { part: "swatch", props: { mark: "highlighted-node" }, words: "Dataset" },
          { part: "swatch", props: { mark: "part" }, words: "Transform job" },
          { part: "swatch", props: { mark: "group" }, words: "Stage" },
          { part: "arrow", words: "Lineage: data [transport]" },
        ],
      },
      aligned,
    )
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
      children: [heading, child, key],
    }
  },
})
