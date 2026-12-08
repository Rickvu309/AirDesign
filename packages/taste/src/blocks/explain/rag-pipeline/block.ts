import { BlockPropertyError, choice, counts, filled, items } from "../../../block-props.js"
import { type LayoutFrame, noPadding } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { joinLastWords } from "../../../last-words.js"
import { linkKey } from "../../../families/labels/card-labels.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { place } from "../../../families/zones/poster-marks.js"
import type { Rect } from "../../../families/zones/poster-routes.js"
import { stageLayout } from "../../../families/pipelines/stage-layout.js"
import { stagePosterPage } from "../../../families/pipelines/stage-poster.js"
import type { ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"

const parts = [
  {
    name: "Policies",
    layer: "Sources",
    lane: "Index",
    type: "Corpus",
    technology: "Amazon S3",
    does: "",
    icon: "aws/s3",
  },
  {
    name: "Chat app",
    layer: "Sources",
    lane: "Query",
    type: "App",
    technology: "Amplify",
    does: "Asks questions",
    icon: "aws/amplify",
  },
  {
    name: "Indexing job",
    layer: "Processing",
    lane: "Index",
    type: "Job",
    technology: "Bedrock",
    does: "Chunks and embeds",
    icon: "aws/bedrock",
  },
  {
    name: "Query service",
    layer: "Processing",
    lane: "Query",
    type: "Service",
    technology: "Lambda",
    does: "Builds prompt",
    icon: "aws/lambda",
  },
  {
    name: "Policy index",
    layer: "Store and model",
    lane: "Index",
    type: "Store",
    technology: "Aurora",
    does: "Chunk vectors",
    icon: "aws/aurora",
  },
  {
    name: "Answer model",
    layer: "Store and model",
    lane: "Query",
    type: "Model",
    technology: "Claude",
    does: "Cites sources",
    icon: "aws/bedrock",
  },
] satisfies readonly ZonePart[]

const links = [
  { from: "Policies", to: "Indexing job", says: "Policy files", over: "S3" },
  { from: "Indexing job", to: "Policy index", says: "Policy vectors", over: "Aurora" },
  { from: "Chat app", to: "Query service", says: "Policy query", over: "web" },
  { from: "Query service", to: "Policy index", says: "Fetches chunks", over: "Aurora" },
  { from: "Query service", to: "Answer model", says: "Query and chunks", over: "prompt" },
  { from: "Answer model", to: "Chat app", says: "Cited answer", over: "web" },
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `rag-pipeline: ${note}`)
}

const role = (pattern: RegExp) => (part: ZonePart) => pattern.test(part.type.trim())
const corpus = role(/^corpus$/i)
const indexer = role(/^job$/i)
const store = role(/^store$/i)
const model = role(/^model$/i)
const noCorpus = "a tool-and-model chain with no indexed corpus: use agent-architecture"

const slide = counts({ stages: 4, across: 3, elements: 9, links: 12 })
const poster = counts({ stages: 5, across: 4, elements: 15, links: 24, zones: 7 })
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

const split = (field: string, note: string): never =>
  refuse(field, `${note}. Split it into indexing and query views, and give both the same retrieval-store name`)

function grounding(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  if (!elements.some(corpus) || !elements.some(store)) refuse("elements", noCorpus)
  const stores = elements.filter(store)
  if (stores.length > 1) refuse("elements", "draw one retrieval store that both lanes use")
  const lanes = [...new Set(elements.map(({ lane = "" }) => lane.trim()))]
  if (lanes.length !== 2 || lanes.includes(""))
    refuse("elements", "put every part in one of two lanes: the indexing lane first, then the query lane")
  const [indexing, query] = lanes as [string, string]
  const shared = stores[0]!.name.trim()
  const laneOf = new Map(elements.map(({ name, lane = "" }) => [name.trim(), lane.trim()]))
  const kind = new Map(elements.map((part) => [part.name.trim(), part]))
  const into = (name: string) => flows.filter(({ to }) => to.trim() === name).map(({ from }) => from.trim())
  if (!elements.some(indexer))
    refuse("elements", "add the indexing job that chunks and embeds the corpus, with type Job")
  if (!elements.some(model)) refuse("elements", "add the model that writes the grounded answer, with type Model")
  const writers = into(shared).filter((name) => laneOf.get(name) === indexing && indexer(kind.get(name)!))
  if (writers.length === 0) refuse("links", `link the indexing Job in the ${indexing} lane to ${shared}`)
  const fed = (name: string, seen: ReadonlySet<string>): boolean =>
    into(name).some((from) => {
      const part = kind.get(from)
      if (part === undefined || seen.has(from)) return false
      return corpus(part) || (indexer(part) && fed(from, new Set([...seen, from])))
    })
  for (const name of writers)
    if (!fed(name, new Set([name])))
      refuse("links", `link the corpus to ${name} so the reader can follow it into ${shared}`)
  const readers = into(shared).filter((name) => laneOf.get(name) === query)
  if (readers.length === 0) refuse("links", `link the ${query} lane to ${shared} to show the retrieval read`)
  const grounded = elements
    .filter(model)
    .some((part) => into(part.name.trim()).some((from) => from === shared || readers.includes(from)))
  if (!grounded) refuse("links", `link ${shared} or its reader to the model with the retrieved chunks`)
}

const cardStyle = (part: ZonePart) =>
  store(part) ? ({ tone: "light", emphasis: "emphasised" } as const) : ({ tone: "quiet" } as const)

function system(elements: readonly ZonePart[], flows: readonly ZoneLink[], width: number, kit: Kit) {
  grounding(elements, flows)
  return stageLayout(
    {
      parts: elements,
      links: flows,
      width,
      limits: {
        most: kit.number("{sizing.ragPipeline.stages}"),
        across: kit.number("{sizing.ragPipeline.partsPerStage}"),
      },
      cardStyle,
      gutterLimit: kit.number("{sizing.ragPipeline.gutter.max}"),
      labelRun: kit.number("{sizing.ragPipeline.labelRun}"),
      labelLines: kit.number("{sizing.ragPipeline.labelLines}"),
      refuse,
    },
    kit,
  ).child
}

const posterEntries = [
  { part: "swatch", props: { mark: "highlighted-node" }, words: "Shared store" },
  { part: "swatch", props: { mark: "part" }, words: "Part" },
  { part: "swatch", props: { mark: "group" }, words: "Stage" },
  { part: "arrow", words: "Link step, numbered as in Steps" },
] as const

function posterKey(kit: Kit, at: Rect): LayoutFrame {
  const sample = kit.number("{part.legend.swatch}") + kit.number("{part.legend.near}")
  const entry = (words: string) => sample + kit.labelSize(words, "caption").w + kit.number("{part.legend.gap}")
  const w = Math.ceil(
    posterEntries.reduce((sum, { words }) => sum + entry(words), 0) * kit.number("{sizing.ragPipeline.keySlack}"),
  )
  return {
    type: "frame",
    name: "Key row",
    props: { ...place(at), layout: { mode: "row", gap: 0, padding: noPadding, align: "center-right" } },
    children: [
      kit.part(
        "legend",
        { name: "Key", sampleSize: "diagram", entries: posterEntries },
        { box: { x: 0, y: 0, w, h: 0, rotation: 0, flipH: false, flipV: false }, sizing: { w: "fixed", h: "hug" } },
      ),
    ],
  }
}

function posterOf(title: string, elements: readonly ZonePart[], links: readonly ZoneLink[], kit: Kit) {
  grounding(elements, links)
  if (!fits({ size: "poster", elements, links }, poster))
    split(
      "size",
      `the poster fits up to ${String(poster.stages)} stages, ${String(poster.across)} parts in a stage and ${String(poster.elements)} parts`,
    )
  return stagePosterPage(
    {
      name: "RAG pipeline",
      title,
      parts: elements,
      links: links.map((link) => ({ ...link, says: joinLastWords(link.says?.trim() ?? "") })),
      limits: { most: poster.stages, across: poster.across },
      cardStyle,
      look: { outline: false, focusWeight: "{stroke.heavy}" },
      returnsAnywhere: true,
      inputOrder: true,
      pairedReturns: true,
      refuse,
      split,
      key: (at) => posterKey(kit, at),
    },
    kit,
  )
}

export const ragPipeline = defineBlock({
  name: "rag-pipeline",
  evidence: ["An AI system's agents, models, tools and retrieval"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show how indexing and query lanes meet at one retrieval store for a grounded answer.",
  guidance:
    "Use for retrieval-augmented generation. Put each part in one of two lanes through elements.lane: the indexing lane first, then the query lane. Give the indexed documents type Corpus, the indexing job that chunks and embeds them type Job, the one shared store type Store and the answering model type Model. Link the corpus to the indexer, the indexer to the store, a query-lane part to the store, and the retrieved chunks into the model. Return the answer from the model to the asking app as a return link. Use two words or more in says and over for how it travels. Size auto turns a larger system, up to five stages and 15 parts, into a poster on a wide slide that numbers each link in the order listed and lists its says in Steps; list links in the order they happen and write says there as a verb phrase. For a tool-and-model chain with no indexed corpus, use agent-architecture. Write the finding in title.",
  layout: "graph",
  fitWidth: true,
  formOf,
  minimum: { w: "{sizing.ragPipeline.minimum.w}", h: "{sizing.ragPipeline.minimum.h}" },
  partBindings: {
    "part.node.weight": "stroke.heavy",
    "part.swatch.highlight.weight": "stroke.heavy",
  },
  props: {
    size: choice(sizes, "auto"),
    title: filled("Chat app answers only from indexed policies"),
    elements: items(
      ["name", "layer", "lane", "type", "technology", "does"],
      parts,
      { min: 2, max: poster.elements, deferMax: true },
      ["icon"],
    ),
    links: items(["from", "to", "says", "over"], links, { min: 1, max: poster.links, deferMax: true }),
  },
  variants: [],
  advice: "Shorten a link label, or split it into indexing and query views that share the store name.",
  build: (input, kit, _form, width) => {
    const { title, elements, links } = input
    if (formOf(input) === "poster") return posterOf(title, elements, links, kit)
    if (!fits(input, slide)) refuse("size", "use auto or poster for a larger system")
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.ragPipeline.minimum.w}"), width ?? body))
    const child = system(elements, links, w, kit)
    const aligned = {
      box: { x: 0, y: 0, w: child.props.box.w, h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
    } satisfies Parameters<Kit["part"]>[2]
    const heading = kit.part("label", { name: "Finding", text: title, size: "heading", align: "center" }, aligned)
    const key = kit.part(
      "legend",
      {
        name: "Key",
        sampleSize: "diagram",
        entries: [
          { part: "swatch", props: { mark: "highlighted-node" }, words: "Shared store" },
          { part: "swatch", props: { mark: "part" }, words: "Part" },
          { part: "swatch", props: { mark: "group" }, words: "Stage" },
          { part: "arrow", words: linkKey("Link: what moves,", "protocol in bold") },
        ],
      },
      aligned,
    )
    return {
      type: "frame",
      name: "RAG pipeline",
      props: {
        box: { x: 0, y: 0, w, h: kit.number("{layout.region.body.h}"), rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{space.150}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
      },
      children: [heading, child, key],
    }
  },
})
