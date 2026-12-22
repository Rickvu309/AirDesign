import {
  pastMost,
  BlockPropertyError,
  choice,
  counts,
  filled,
  items,
  text,
  quote,
  names,
  advise,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  pathRead,
  pairedPosterPage,
  pathLights,
  stageLayout,
  stageSlide,
  stageFills,
  stagePosterFills,
} from "../../../families/pipelines/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const parts = [
  {
    name: "Planning lead",
    layer: "Orchestration",
    type: "Orchestrator",
    technology: "Vertex AI",
    does: "",
    icon: "lucide/bot",
  },
  {
    name: "Demand analyst",
    layer: "Demand",
    type: "Specialist agent",
    technology: "Vertex AI",
    does: "Builds the sales forecast",
    icon: "lucide/chart-line",
  },
  {
    name: "Stock planner",
    layer: "Stock",
    type: "Specialist agent",
    technology: "Vertex AI",
    does: "Finds stock gaps",
    icon: "lucide/boxes",
  },
  {
    name: "Task ledger",
    layer: "Shared state",
    type: "Shared memory",
    technology: "Firestore",
    does: "",
    icon: "lucide/notebook-pen",
  },
] satisfies readonly ZonePart[]

const runtime = ""

const links = [
  { from: "Planning lead", to: "Demand analyst", says: "Request forecast", over: "task" },
  { from: "Demand analyst", to: "Planning lead", says: "Return forecast", over: "result" },
  { from: "Planning lead", to: "Stock planner", says: "Find stock gaps", over: "task" },
  { from: "Stock planner", to: "Planning lead", says: "Return gaps", over: "result" },
  { from: "Demand analyst", to: "Task ledger", says: "Save forecast", over: "write" },
  { from: "Stock planner", to: "Task ledger", says: "Save gaps", over: "write" },
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `multi-agent-system: ${note}`)
}
const wish = (field: string, note: string) => advise(field, "block-form", note)

const role = (pattern: RegExp) => (part: ZonePart) => pattern.test(part.type.trim())
const orchestrator = role(/^orchestrator$/i)
const memory = role(/^(shared memory|task state)$/i)
const specialist = role(/^(agent|specialist agent)$/i)

const slide = counts({ lanes: 3, elements: 5, links: 12 })
const poster = counts({ lanes: 4, elements: 9, links: 16 })
const sizes = ["auto", "slide", "poster"] as const
type Counts = {
  readonly size: (typeof sizes)[number]
  readonly elements: readonly ZonePart[]
  readonly links: readonly unknown[]
}

function fits({ elements, links }: Counts, limits: typeof slide | typeof poster) {
  return (
    elements.length <= limits.elements &&
    links.length <= limits.links &&
    elements.filter(specialist).length <= limits.lanes
  )
}

function formOf(input: Counts) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fits(input, slide) ? "poster" : undefined
}

const splitBy =
  "Split it by orchestration scenario or specialist group, and repeat the orchestrator, shared memory and handoff names."
const split = (field: string, note: string): never => refuse(field, `${note}. ${splitBy.slice(0, -1)}`)

const cardStyle = () => ({ tone: "quiet" }) as const

function roles(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  const agents = elements.filter(specialist)
  if (agents.length === 0) refuse("elements", "name at least one part with type Specialist agent")
  if (agents.length < 2)
    wish(
      "elements",
      "one specialist is fewer than the 2 this block reads well with. For one agent's internals, use agent-architecture.",
    )
  const leads = elements.filter(orchestrator)
  if (leads.length !== 1) refuse("elements", "name exactly one part with type Orchestrator")
  const stores = elements.filter(memory)
  if (stores.length !== 1) refuse("elements", "name exactly one store with type Shared memory")
  const other = elements.find((part) => !specialist(part) && !orchestrator(part) && !memory(part))
  if (other !== undefined)
    refuse("elements", `give ${quote(other.name)} type Specialist agent, Orchestrator or Shared memory`)
  const [lead] = leads as [ZonePart]
  const [store] = stores as [ZonePart]
  const joins = (a: string, b: string) => flows.some(({ from, to }) => from.trim() === a && to.trim() === b)
  const lanes = new Set<string>()
  for (const agent of agents) {
    const name = agent.name.trim()
    if (lanes.has(agent.layer.trim()))
      wish("elements", `${quote(agent.layer)} holds two specialists. Give each specialist its own layer.`)
    lanes.add(agent.layer.trim())
    if (!joins(lead.name.trim(), name))
      wish("links", `${quote(lead.name)} asks nothing of ${quote(name)}. Link them with the work it delegates.`)
    if (!joins(name, lead.name.trim()))
      wish("links", `${quote(name)} returns nothing to ${quote(lead.name)}. Link its result back.`)
  }
  const users = [lead, ...agents].filter(
    ({ name }) => joins(name.trim(), store.name.trim()) || joins(store.name.trim(), name.trim()),
  )
  if (users.length < 2)
    wish(
      "links",
      `${String(users.length)} agents use ${quote(store.name)}, and shared memory reads best with two or more. Link each agent that reads or writes it.`,
    )
  const reply = ({ from, to }: { readonly from: string; readonly to: string }) =>
    from.trim() !== lead.name.trim() && to.trim() === lead.name.trim()
  return { agents, lead, store, reply }
}

function laid(elements: readonly ZonePart[], flows: readonly ZoneLink[], path?: readonly string[]) {
  const { agents, lead, store, reply } = roles(elements, flows)
  const stages = { lead: "Orchestrator", agents: "Specialists", store: "Shared memory" }
  return {
    parts: [
      { ...lead, layer: stages.lead },
      ...agents.map((agent) => ({ ...agent, layer: stages.agents })),
      { ...store, layer: stages.store },
    ],
    links: flows,
    cardStyle,
    gutterReturns: true,
    lights: pathLights(path, elements, (link) => link.from.trim() === lead.name.trim() && !reply(link)),
  }
}

function system(
  elements: readonly ZonePart[],
  flows: readonly ZoneLink[],
  width: number,
  kit: Kit,
  path?: readonly string[],
  title = "",
) {
  return stageLayout(
    {
      ...laid(elements, flows, path),
      title,
      width,
      limits: {
        most: kit.number("{sizing.multiAgentSystem.stages}"),
        across: kit.number("{sizing.multiAgentSystem.lanes}"),
      },
      share: kit.number("{sizing.multiAgentSystem.share}"),
      refuse,
    },
    kit,
  ).child
}

function posterOf(
  {
    title,
    note,
    elements,
    links,
    path,
  }: {
    readonly title: string
    readonly note: string
    readonly elements: readonly ZonePart[]
    readonly links: readonly ZoneLink[]
    readonly path?: readonly string[] | undefined
  },
  kit: Kit,
) {
  const told = { reads: "a poster", fix: splitBy }
  pastMost("elements", elements.filter(specialist).length, poster.lanes, { things: "specialists", ...told })
  pastMost("links", links.length, poster.links, { things: "links", ...told })
  const { agents, lead, store } = roles(elements, links)
  return pairedPosterPage(
    {
      name: "Multi-agent system",
      title,
      note,
      lead,
      agents,
      store,
      links,
      lights: laid(elements, links, path).lights,
      refuse,
      split,
    },
    kit,
  )
}

export const multiAgentSystem = defineBlock({
  name: "multi-agent-system",
  evidence: ["An AI system's agents, models, tools and retrieval"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show an orchestrator, specialist agents in lanes, their results and shared memory.",
  guidance:
    "Use for several independently deciding agents. Give one part type Orchestrator, one store type Shared memory, and each specialist type Specialist agent in its own layer, which names its lane; put roles and duties on the cards and name products once in runtime. Link the orchestrator to each specialist with the work asked in says, link each specialist back with its result, and link at least two agents to the shared memory. Use the same nouns in duties, requests and results. Use two words or more in says, and over for the kind of exchange, such as task, result or write. Size auto turns up to four specialist lanes into a poster on a wide slide that puts the orchestrator above the specialists and the shared memory below them. For one agent's internals, use agent-architecture. Write the finding in title. List the parts of the one relationship to light in path, in order, or set path to [] to light none; a path naming no part lights the orchestrator's requests.",
  layout: "graph",
  leastWhenNarrow: true,
  fill: (props, kit) =>
    formOf(props) === "poster" ? stagePosterFills(kit) : stageFills(kit, props.elements, props.links, props),
  fitWidth: true,
  formOf,
  minimum: { w: "{sizing.multiAgentSystem.minimum.w}", h: "{sizing.multiAgentSystem.minimum.h}" },
  props: {
    size: choice(sizes, "auto"),
    title: filled("Planning lead splits restocking between two agents"),
    path: names(["Planning lead", "Demand analyst", "Stock planner"], { min: 0, max: 6, deferMax: true }),
    runtime: text(runtime),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      parts,
      { min: 2, max: poster.elements, deferMax: true },
      ["icon"],
    ),
    links: items(["from", "to", "says", "over"], links, { min: 1, max: poster.links, deferMax: true }),
  },
  variants: [],
  fitNotes: ["Four layers fill the slide: leave `runtime` empty and drop the icons."],
  advice: "Shorten a handoff label, or split it by orchestration scenario or specialist group.",
  build: (input, kit, _form, width) => {
    pathRead(input.path)
    const { title, runtime: note, elements, links } = input
    if (formOf(input) === "poster") return posterOf({ title, note, elements, links, path: input.path }, kit)
    const told = { reads: "a slide", fix: "Use size auto or poster for more specialists." }
    pastMost("elements", elements.filter(specialist).length, slide.lanes, { things: "specialists", ...told })
    pastMost("links", links.length, slide.links, { things: "links", ...told })
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.multiAgentSystem.minimum.w}"), width ?? body))
    const child = system(elements, links, w, kit, input.path, title)
    const aligned = {
      box: { x: 0, y: 0, w: child.props.box.w, h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
    } satisfies Parameters<Kit["part"]>[2]
    const footnote =
      note.trim() === ""
        ? []
        : [kit.part("label", { name: "Runtime", text: note, size: "caption", emphasis: "muted" }, aligned)]
    return stageSlide(kit, { name: "Multi-agent system", title, child, w, below: footnote })
  },
})
