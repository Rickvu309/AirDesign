import { BlockPropertyError, choice, counts, filled, items, text } from "../../../block-props.js"
import { drawBlock, type LayoutFrame, noPadding } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { joinLastWords } from "../../../last-words.js"
import { linkKey } from "../../../families/labels/card-labels.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { type IconEntry, iconKey } from "../../../families/labels/icon-key.js"
import { place } from "../../../families/zones/poster-marks.js"
import type { Rect } from "../../../families/zones/poster-routes.js"
import { stageBands } from "./stage-bands.js"
import { stagePosterPage } from "../../../families/pipelines/stage-poster.js"
import type { ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"

const parts = [
  {
    name: "Planning lead",
    layer: "Orchestration",
    type: "Orchestrator",
    technology: "",
    does: "",
    icon: "gcp/vertex-ai",
  },
  {
    name: "Demand analyst",
    layer: "Demand",
    type: "Specialist agent",
    technology: "",
    does: "Builds the sales forecast",
    icon: "gcp/vertex-ai",
  },
  {
    name: "Stock planner",
    layer: "Stock",
    type: "Specialist agent",
    technology: "",
    does: "Finds stock gaps",
    icon: "gcp/vertex-ai",
  },
  {
    name: "Task ledger",
    layer: "Shared state",
    type: "Shared memory",
    technology: "",
    does: "",
    icon: "gcp/firestore",
  },
] satisfies readonly ZonePart[]

const runtime = ""

const iconWords: Readonly<Record<string, string>> = {
  "gcp/vertex-ai": "Vertex AI agent",
  "gcp/firestore": "Firestore task ledger",
}

const iconRow = (
  icons: readonly IconEntry[],
  kit: Kit,
  box: Rect & { rotation: number; flipH: boolean; flipV: boolean },
) =>
  drawBlock({
    type: "frame",
    name: "Icon key",
    props: {
      box,
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "row", gap: kit.number("{part.legend.gap}"), padding: noPadding, align: "center-center" },
    },
    children: iconKey(kit, icons, kit.number("{part.legend.near}")),
  })

function iconEntries(elements: readonly ZonePart[], flows: readonly ZoneLink[]): readonly IconEntry[] {
  const { lead, store } = roles(elements, flows)
  const icons = [lead.icon, store.icon].map((icon) => icon?.trim() ?? "")
  return [...new Set(icons)].flatMap((icon) =>
    iconWords[icon] === undefined ? [] : [{ icon, words: iconWords[icon] }],
  )
}

const links = [
  { from: "Planning lead", to: "Demand analyst", says: "Sales forecast request", over: "task" },
  { from: "Demand analyst", to: "Planning lead", says: "Sales forecast", over: "result" },
  { from: "Planning lead", to: "Stock planner", says: "Stock gap request", over: "task" },
  { from: "Stock planner", to: "Planning lead", says: "Stock gaps", over: "result" },
  { from: "Demand analyst", to: "Task ledger", says: "Sales forecast", over: "write" },
  { from: "Stock planner", to: "Task ledger", says: "Stock gaps", over: "write" },
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `multi-agent-system: ${note}`)
}

const role = (pattern: RegExp) => (part: ZonePart) => pattern.test(part.type.trim())
const orchestrator = role(/^orchestrator$/i)
const memory = role(/^(shared memory|task state)$/i)
const specialist = role(/^(agent|specialist agent)$/i)
const oneAgent = "one agent's internals: use agent-architecture"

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

const split = (field: string, note: string): never =>
  refuse(
    field,
    `${note}. Split it by orchestration scenario or specialist group, and repeat the orchestrator, shared memory and handoff names`,
  )

const cardStyle = () => ({ tone: "quiet" }) as const

function roles(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  const agents = elements.filter(specialist)
  if (agents.length < 2) refuse("elements", oneAgent)
  const leads = elements.filter(orchestrator)
  if (leads.length !== 1) refuse("elements", "name exactly one part with type Orchestrator")
  const stores = elements.filter(memory)
  if (stores.length !== 1) refuse("elements", "name exactly one store with type Shared memory")
  const other = elements.find((part) => !specialist(part) && !orchestrator(part) && !memory(part))
  if (other !== undefined) refuse("elements", `give ${other.name} type Specialist agent, Orchestrator or Shared memory`)
  const [lead] = leads as [ZonePart]
  const [store] = stores as [ZonePart]
  const joins = (a: string, b: string) => flows.some(({ from, to }) => from.trim() === a && to.trim() === b)
  const lanes = new Set<string>()
  for (const agent of agents) {
    const name = agent.name.trim()
    if (lanes.has(agent.layer.trim()))
      refuse("elements", `${agent.layer} holds two specialists: give each specialist its own layer`)
    lanes.add(agent.layer.trim())
    if (!joins(lead.name.trim(), name)) refuse("links", `delegate work from ${lead.name} to ${name}`)
    if (!joins(name, lead.name.trim())) refuse("links", `return the result of ${name} to ${lead.name}`)
  }
  const users = [lead, ...agents].filter(
    ({ name }) => joins(name.trim(), store.name.trim()) || joins(store.name.trim(), name.trim()),
  )
  if (users.length < 2) refuse("links", `link at least two agents to ${store.name}`)
  const reply = ({ from, to }: { readonly from: string; readonly to: string }) =>
    from.trim() !== lead.name.trim() && to.trim() === lead.name.trim()
  return { agents, lead, store, reply }
}

function system(elements: readonly ZonePart[], flows: readonly ZoneLink[], width: number, kit: Kit) {
  const { agents, lead, store, reply } = roles(elements, flows)
  return stageBands(
    {
      parts: agents,
      above: lead,
      below: store,
      links: flows,
      width,
      limits: { most: kit.number("{sizing.multiAgentSystem.lanes}"), across: 1 },
      cardStyle,
      gutterLimit: kit.number("{sizing.multiAgentSystem.gutter.max}"),
      cardFloor: kit.number("{sizing.multiAgentSystem.card}"),
      reply,
      refuse,
    },
    kit,
  ).child
}

const posterEntries = [
  { part: "swatch", props: { mark: "group" }, words: "Lane" },
  { part: "arrow", words: "Request or write, numbered as in Steps" },
  { part: "arrow", props: { message: "reply" }, words: "Returned result" },
] as const

function posterKey(kit: Kit, at: Rect, icons: readonly IconEntry[]): LayoutFrame {
  const sample = kit.number("{part.legend.swatch}") + kit.number("{part.legend.near}")
  const entry = (words: string) => sample + kit.labelSize(words, "caption").w
  const w = Math.ceil(
    posterEntries.reduce((sum, { words }) => sum + entry(words) + kit.number("{part.legend.gap}"), 0) *
      kit.number("{sizing.multiAgentSystem.keySlack}"),
  )
  return {
    type: "frame",
    name: "Key row",
    props: {
      ...place(at),
      layout: {
        mode: "row",
        gap: icons.length === 0 ? 0 : kit.number("{part.legend.gap}"),
        padding: noPadding,
        align: "center-right",
      },
    },
    children: [
      kit.part(
        "legend",
        {
          name: "Key",
          sampleSize: "diagram",
          entries: posterEntries,
        },
        { box: { x: 0, y: 0, w, h: 0, rotation: 0, flipH: false, flipV: false }, sizing: { w: "fixed", h: "hug" } },
      ),
      ...iconKey(kit, icons, kit.number("{part.legend.near}")),
    ],
  }
}

function posterOf(
  title: string,
  subtitle: string,
  elements: readonly ZonePart[],
  links: readonly ZoneLink[],
  kit: Kit,
) {
  const { agents, lead, store, reply } = roles(elements, links)
  if (!fits({ size: "poster", elements, links }, poster))
    split("size", `the poster fits up to ${String(poster.lanes)} specialist lanes and ${String(poster.links)} links`)
  return stagePosterPage(
    {
      name: "Multi-agent system",
      title,
      subtitle,
      parts: agents,
      links: links.map((link) => ({ ...link, says: joinLastWords(link.says?.trim() ?? "") })),
      bands: { above: lead, below: store, reply },
      limits: { most: poster.lanes, across: 1 },
      cardStyle,
      look: { outline: false },
      refuse,
      split,
      key: (at) => posterKey(kit, at, iconEntries(elements, links)),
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
    "Use for several independently deciding agents. Give one part type Orchestrator, one store type Shared memory, and each specialist type Specialist agent in its own layer, which names its lane; put roles and duties on the cards and name products once in runtime. Link the orchestrator to each specialist with the work asked in says, link each specialist back with its result, and link at least two agents to the shared memory. Use the same nouns in duties, requests and results. Use two words or more in says, and over for the kind of exchange, such as task, result or write. Size auto turns up to four specialist lanes into a poster on a wide slide that numbers each handoff and lists its says in Steps; write says there as a verb phrase. For one agent's internals, use agent-architecture. Write the finding in title.",
  layout: "graph",
  fitWidth: true,
  formOf,
  minimum: { w: "{sizing.multiAgentSystem.minimum.w}", h: "{sizing.multiAgentSystem.minimum.h}" },
  props: {
    size: choice(sizes, "auto"),
    title: filled("Planning lead splits restocking between two agents"),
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
    const { title, runtime: note, elements, links } = input
    if (formOf(input) === "poster") return posterOf(title, note, elements, links, kit)
    if (!fits(input, slide)) refuse("size", "use auto or poster for more specialists")
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.multiAgentSystem.minimum.w}"), width ?? body))
    const child = system(elements, links, w, kit)
    const aligned = {
      box: { x: 0, y: 0, w: child.props.box.w, h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
    } satisfies Parameters<Kit["part"]>[2]
    const heading = kit.part("label", { name: "Finding", text: title, size: "heading", align: "center" }, aligned)
    const footnote =
      note.trim() === ""
        ? []
        : [
            kit.part(
              "label",
              { name: "Runtime", text: note, size: "caption", emphasis: "muted", align: "center" },
              aligned,
            ),
          ]
    const key = kit.part(
      "legend",
      {
        name: "Key",
        sampleSize: "diagram",
        entries: [
          { part: "swatch", props: { mark: "group" }, words: "Lane" },
          { part: "arrow", words: linkKey("Work or data,", "kind in bold") },
          { part: "arrow", props: { message: "reply" }, words: linkKey("Result,", "kind in bold") },
        ],
      },
      aligned,
    )
    const icons = iconEntries(elements, links)
    const iconLine = icons.length === 0 ? [] : [iconRow(icons, kit, aligned.box)]
    return {
      type: "frame",
      name: "Multi-agent system",
      props: {
        box: { x: 0, y: 0, w, h: kit.number("{layout.region.body.h}"), rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{space.150}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
      },
      children: [heading, child, key, ...iconLine, ...footnote],
    }
  },
})
