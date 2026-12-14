import { BlockPropertyError, choice, counts, filled, items, names } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { joinLastWords } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { stageLayout, stageSlide, pathLights, stageFills } from "../../../families/pipelines/index.js"
import { stagePosterPage } from "../../../families/pipelines/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"
import { type LayoutFrame, noPadding } from "../../../tree/index.js"
import { place } from "../../../families/zones/index.js"
import type { Rect } from "../../../families/zones/index.js"

const parts = [
  {
    name: "Policies",
    layer: "Sources",
    lane: "Index",
    type: "Corpus",
    technology: "Amazon S3",
    does: "",
    icon: "lucide/file-stack",
  },
  {
    name: "Chat app",
    layer: "Sources",
    lane: "Query",
    type: "App",
    technology: "Amplify",
    does: "Asks questions",
    icon: "lucide/message-square",
  },
  {
    name: "Indexing job",
    layer: "Processing",
    lane: "Index",
    type: "Job",
    technology: "Bedrock",
    does: "Chunks and embeds",
    icon: "lucide/scan-text",
  },
  {
    name: "Query service",
    layer: "Processing",
    lane: "Query",
    type: "Service",
    technology: "Lambda",
    does: "Builds prompt",
    icon: "lucide/search",
  },
  {
    name: "Policy index",
    layer: "Store and model",
    lane: "Index",
    type: "Store",
    technology: "Aurora",
    does: "Chunk vectors",
    icon: "lucide/database",
  },
  {
    name: "Answer model",
    layer: "Store and model",
    lane: "Query",
    type: "Model",
    technology: "Claude",
    does: "Cites sources",
    icon: "lucide/sparkles",
  },
] satisfies readonly ZonePart[]

const links = [
  { from: "Policies", to: "Indexing job", says: "Policy files", over: "S3" },
  { from: "Indexing job", to: "Policy index", says: "Chunk vectors", over: "Aurora" },
  { from: "Chat app", to: "Query service", says: "Policy query", over: "HTTPS" },
  { from: "Query service", to: "Policy index", says: "Fetch top policy chunks", over: "Aurora" },
  { from: "Query service", to: "Answer model", says: "Send query and chunks", over: "prompt" },
  { from: "Answer model", to: "Chat app", says: "Cited answer", over: "HTTPS" },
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

function retrieval(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  const stores = new Set(elements.filter(store).map(({ name }) => name.trim()))
  const readers = new Set(flows.filter(({ to }) => stores.has(to.trim())).map(({ from }) => from.trim()))
  const lanes = [...new Set(elements.map(({ lane }) => lane?.trim() ?? ""))]
  const query = new Set(
    elements.filter(({ lane }) => (lane?.trim() ?? "") === lanes.at(-1)).map(({ name }) => name.trim()),
  )
  return ({ from }: ZoneLink) => readers.has(from.trim()) && query.has(from.trim())
}

function system(
  elements: readonly ZonePart[],
  flows: readonly ZoneLink[],
  width: number,
  kit: Kit,
  path?: readonly string[],
  title = "",
) {
  grounding(elements, flows)
  return stageLayout(
    {
      title,
      parts: elements,
      links: flows,
      width,
      limits: {
        most: kit.number("{sizing.ragPipeline.stages}"),
        across: kit.number("{sizing.ragPipeline.partsPerStage}"),
      },
      cardStyle,
      lights: pathLights(path, elements, retrieval(elements, flows)),
      gutterLimit: kit.number("{sizing.ragPipeline.gutter.max}"),
      labelRun: kit.number("{sizing.ragPipeline.labelRun}"),
      labelLines: kit.number("{sizing.ragPipeline.labelLines}"),
      refuse,
    },
    kit,
  ).child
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

export const ragPipeline = defineBlock({
  name: "rag-pipeline",
  evidence: ["An AI system's agents, models, tools and retrieval"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show how indexing and query lanes meet at one retrieval store for a grounded answer.",
  guidance:
    "Use for retrieval-augmented generation. Put each part in one of two lanes through elements.lane: the indexing lane first, then the query lane. Give the indexed documents type Corpus, the indexing job that chunks and embeds them type Job, the one shared store type Store and the answering model type Model. Link the corpus to the indexer, the indexer to the store, a query-lane part to the store, and the retrieved chunks into the model. Return the answer from the model to the asking app as a return link. Use two words or more in says and over for how it travels. Size auto turns a larger system, up to five stages and 15 parts, into a poster on a wide slide that numbers each link in the order listed and lists its says in Steps; list links in the order they happen and write says there as a verb phrase. For a tool-and-model chain with no indexed corpus, use agent-architecture. Write the finding in title. List the parts of the one relationship to light in path, in order, or set path to [] to light none; a path naming no part lights the query lane's reads from the store and into the model.",
  layout: "graph",
  leastWhenNarrow: true,
  fill: (props, kit) => (formOf(props) === "poster" ? [] : stageFills(kit, props.elements, props.links, props)),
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
    path: names(["Query service", "Policy index", "Answer model"], { min: 0, max: 6 }),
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
    const child = system(elements, links, w, kit, input.path, title)
    return stageSlide(kit, { name: "RAG pipeline", title, child, w })
  },
})
