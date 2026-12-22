import { sameValue } from "@airdesign/doom"
import { pastMost, BlockPropertyError, filled, items, quote, names, advise } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { pathRead, stageLayout, stageSlide, pathLights, stageFills } from "../../../families/pipelines/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const sampleParts = [
  {
    name: "Support chat",
    layer: "Entry",
    type: "Channel",
    technology: "",
    does: "Sends prompts",
    icon: "lucide/message-square",
  },
  {
    name: "Content filter",
    layer: "Inputs",
    type: "Guardrail",
    technology: "Bedrock",
    does: "Blocks unsafe prompts",
    icon: "lucide/shield-check",
  },
  {
    name: "Session memory",
    layer: "Inputs",
    type: "Memory",
    technology: "DynamoDB",
    does: "Keeps order history",
    icon: "lucide/database",
  },
  {
    name: "Support agent",
    layer: "Agent",
    type: "Agent",
    technology: "AgentCore",
    does: "Chooses the next action",
    icon: "lucide/bot",
  },
  {
    name: "Reasoning model",
    layer: "Model and tools",
    type: "Model",
    technology: "Claude",
    does: "Plans each step",
    icon: "lucide/brain",
  },
  {
    name: "Order lookup",
    layer: "Model and tools",
    type: "Tool",
    technology: "AWS Lambda",
    does: "Gets order status",
    icon: "lucide/package-search",
  },
] satisfies readonly ZonePart[]

const sampleLinks = [
  { from: "Support chat", to: "Content filter", says: "Chat prompt", over: "HTTPS" },
  { from: "Content filter", to: "Support agent", says: "Screened prompt", over: "AgentCore" },
  { from: "Session memory", to: "Support agent", says: "Read order history", over: "memory read" },
  { from: "Support agent", to: "Reasoning model", says: "Request plan", over: "model call" },
  { from: "Support agent", to: "Order lookup", says: "Send order ID", over: "tool call" },
  { from: "Order lookup", to: "Support agent", says: "Return status", over: "tool result" },
  { from: "Support agent", to: "Session memory", says: "Save order history", over: "memory write" },
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `agent-architecture: ${note}`)
}
const wish = (field: string, note: string) => advise(field, "block-form", note)

const role = (pattern: RegExp) => (part: ZonePart) => pattern.test(part.type.trim())
const agent = role(/^agent$/i)
const capability = role(/^(model|tool|memory)$/i)
const guardrail = role(/^guardrail$/i)
const channel = role(/^channel$/i)
const required = [
  { kind: "Model", is: role(/^model$/i) },
  { kind: "Tool", is: role(/^tool$/i) },
  { kind: "Memory", is: role(/^memory$/i) },
  { kind: "Guardrail", is: guardrail },
] as const

function system(
  elements: readonly ZonePart[],
  flows: readonly ZoneLink[],
  width: number,
  kit: Kit,
  path?: readonly string[],
  title = "",
) {
  const agents = elements.filter(agent)
  const [decider] = agents
  if (decider === undefined) refuse("elements", "name the one deciding part with type Agent")
  if (agents.length > 1)
    wish(
      "elements",
      `${String(agents.length)} parts have type Agent, and this block reads best with one. Keep one deciding part, or use multi-agent-system.`,
    )
  if (elements.some(role(/^(index|vector index|corpus|vector store|retrieval store)$/i)))
    wish("elements", "these parts retrieve over an indexed corpus, which rag-pipeline shows better.")
  const one = decider!.name.trim()
  const deciders = new Set(agents.map(({ name }) => name.trim()))
  for (const { kind, is } of required)
    if (!elements.some(is))
      wish(
        "elements",
        `no part has type ${kind}. Add the agent's ${kind.toLowerCase()}, or leave it out if it has none.`,
      )
  const named = (name: string) => elements.find((part) => part.name.trim() === name.trim())
  const unknown = elements.find((part) => !agent(part) && !capability(part) && !guardrail(part) && !channel(part))
  if (unknown !== undefined)
    wish(
      "elements",
      `${quote(unknown.name)} has none of the types Agent, Model, Tool, Memory, Guardrail or Channel. Give it one so its role reads.`,
    )
  pastMost("elements", elements.filter(channel).length, 1, {
    things: "Channel parts",
    reads: "one agent",
    fix: "Give the one app the prompt comes from.",
  })
  const joins = (a: string, b: string) =>
    flows.some(
      ({ from, to }) =>
        (a === "" ? deciders.has(from.trim()) : from.trim() === a) &&
        (b === "" ? deciders.has(to.trim()) : to.trim() === b),
    )
  for (const part of elements.filter(capability)) {
    const name = part.name.trim()
    if (!joins("", name) && !(role(/^memory$/i)(part) && joins(name, "")))
      wish(
        "links",
        `no link runs from ${quote(one)} to ${quote(part.name)}. Link them to show the access the agent uses.`,
      )
  }
  for (const part of elements.filter(role(/^tool$/i)))
    if (!joins(part.name.trim(), ""))
      wish("links", `${quote(part.name)} returns nothing to ${quote(one)}. Link its result back to the agent.`)
  for (const part of elements.filter(guardrail))
    if (!flows.some(({ from, to }) => [from.trim(), to.trim()].includes(part.name.trim())))
      wish("links", `no link reaches ${quote(part.name)}. Put it on the exchange it checks.`)
  for (const part of elements.filter(channel))
    if (
      !flows.some(
        ({ from, to }) => from.trim() === part.name.trim() && named(to) !== undefined && guardrail(named(to)!),
      )
    )
      wish("links", `${quote(part.name)} sends no prompt to a guardrail. Link them to show what is checked.`)
  for (const { from, to } of flows) {
    const ends = [named(from), named(to)]
    if (ends.every((end) => end !== undefined && capability(end)))
      wish(
        "links",
        `${quote(from)} answers ${quote(to)} directly. Link each one to ${quote(one)} if the agent is between them.`,
      )
  }
  return stageLayout(
    {
      title,
      parts: elements,
      links: flows,
      width,
      limits: {
        most: kit.number("{sizing.agentArchitecture.stages}"),
        across: kit.number("{sizing.agentArchitecture.partsPerStage}"),
      },
      cardStyle: () => ({ tone: "quiet" }),
      lights: pathLights(path, elements, ({ from, to }) => {
        const [source, target] = [named(from), named(to)]
        return source !== undefined && target !== undefined && agent(source) && role(/^(model|tool)$/i)(target)
      }),
      gutterLimit: kit.number("{sizing.agentArchitecture.gutter.max}"),
      rowGap: kit.number("{sizing.agentArchitecture.rowGap}"),
      cardFloor: kit.number("{sizing.agentArchitecture.card}"),
      inset: kit.number("{sizing.agentArchitecture.inset}"),
      refuse,
    },
    kit,
  ).child
}

export const agentArchitecture = defineBlock({
  name: "agent-architecture",
  evidence: ["An AI system's agents, models, tools and retrieval"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show one deciding AI agent with its model, tools, memory and guardrail.",
  guidance:
    "Use for what one AI agent is made of. Give exactly one part type Agent, and others type Model, Tool, Memory or Guardrail. Optionally give the app the prompt comes from type Channel and link it to the guardrail. List stages left to right in elements.layer: inputs such as the channel, the guardrail and memory, the agent, then its model and tools. Link the agent to every capability, return each tool result and memory write to the bottom card of its stage, and put the guardrail on the exchange it checks. Use two words or more in says for the call, result, read or write, and over for how it travels. For two or more deciding agents, use multi-agent-system. For retrieval over an indexed corpus, use rag-pipeline. Write the finding in title. List the parts of the one relationship to light in path, in order, or set path to [] to light none; a path naming no part lights the agent's calls to its model and tools.",
  layout: "graph",
  leastWhenNarrow: true,
  fill: (props, kit) => stageFills(kit, props.elements, props.links, props),
  fitWidth: true,
  minimum: { w: "{sizing.agentArchitecture.minimum.w}", h: "{sizing.agentArchitecture.minimum.h}" },
  props: {
    title: filled("Support agent alone calls its model, memory and tool"),
    path: names(["Support agent", "Reasoning model", "Order lookup", "Session memory"], {
      min: 0,
      max: 6,
      deferMax: true,
    }),
    elements: items(["name", "layer", "type", "technology", "does"], sampleParts, { min: 2, max: 9, deferMax: true }, [
      "icon",
    ]),
    links: items(["from", "to", "says", "over"], sampleLinks, { min: 1, max: 12, deferMax: true }),
  },
  variants: [],
  spacing: { "space.200": "{space.100}" },
  advice: "Shorten a link label or split independent tool paths across slides that repeat the agent.",
  build: ({ title, path, elements, links }, kit, _form, width) => {
    pathRead(path)
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.agentArchitecture.minimum.w}"), width ?? body))
    const entry = new Set(sampleParts.filter(channel).map(({ name }) => name))
    const shape = (parts: readonly ZonePart[]) =>
      parts.map((part) =>
        channel(part)
          ? { name: part.name, layer: part.layer, type: part.type, does: part.does, technology: part.technology }
          : { name: part.name, layer: part.layer, type: part.type },
      )
    const sampled =
      kit.number("{sizing.agentArchitecture.entry}") === 0 && sameValue(shape(elements), shape(sampleParts))
    const child = sampled
      ? system(
          elements.filter(({ name }) => !entry.has(name)),
          links.filter(({ from, to }) => !entry.has(from) && !entry.has(to)),
          w,
          kit,
          path,
          title,
        )
      : system(elements, links, w, kit, path, title)
    return stageSlide(kit, { name: "Agent architecture", title, child, w })
  },
})
