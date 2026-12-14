import { sameValue } from "@airdesign/doom"
import { BlockPropertyError, filled, items, quote, names } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { stageLayout, stageSlide, pathLights, stageFills } from "../../../families/pipelines/index.js"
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
  if (agents.length > 1)
    refuse("elements", "two or more deciding agents: use multi-agent-system, or keep exactly one part of type Agent")
  if (elements.some(role(/^(index|vector index|corpus|vector store|retrieval store)$/i)))
    refuse("elements", "retrieval over an indexed corpus: use rag-pipeline")
  const [decider] = agents
  if (decider === undefined) refuse("elements", "name the one deciding part with type Agent")
  const one = decider!.name.trim()
  for (const { kind, is } of required)
    if (!elements.some(is)) refuse("elements", `add the agent's ${kind.toLowerCase()} with type ${kind}`)
  const named = (name: string) => elements.find((part) => part.name.trim() === name.trim())
  const unknown = elements.find((part) => !agent(part) && !capability(part) && !guardrail(part) && !channel(part))
  if (unknown !== undefined)
    refuse("elements", `give ${quote(unknown.name)} type Agent, Model, Tool, Memory, Guardrail or Channel`)
  if (elements.filter(channel).length > 1) refuse("elements", "give one Channel: the app the prompt comes from")
  if (elements.some(channel) && kit.number("{sizing.agentArchitecture.entry}") === 0)
    refuse(
      "elements",
      "a Channel needs a fourth stage that 4:3 slides lack: use a wide slide, or drop the Channel part",
    )
  const joins = (a: string, b: string) => flows.some(({ from, to }) => from.trim() === a && to.trim() === b)
  for (const part of elements.filter(capability)) {
    const name = part.name.trim()
    const used = joins(one, name) || (role(/^memory$/i)(part) && joins(name, one))
    if (!used) refuse("links", `link ${one} to ${quote(part.name)} to show the access it uses`)
  }
  for (const part of elements.filter(role(/^tool$/i)))
    if (!joins(part.name.trim(), one)) refuse("links", `return the result of ${quote(part.name)} to ${quote(one)}`)
  for (const part of elements.filter(guardrail))
    if (!flows.some(({ from, to }) => [from.trim(), to.trim()].includes(part.name.trim())))
      refuse("links", `put ${quote(part.name)} on the exchange it checks`)
  for (const part of elements.filter(channel))
    if (
      !flows.some(
        ({ from, to }) => from.trim() === part.name.trim() && named(to) !== undefined && guardrail(named(to)!),
      )
    )
      refuse("links", `link ${quote(part.name)} to the guardrail to show the prompt it sends`)
  for (const { from, to } of flows) {
    const ends = [named(from), named(to)]
    if (ends.every((end) => end !== undefined && capability(end)))
      refuse("links", `${from} to ${to}: capabilities answer the agent, so link each one to ${one}`)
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
    path: names(["Support agent", "Reasoning model", "Order lookup", "Session memory"], { min: 0, max: 6 }),
    elements: items(["name", "layer", "type", "technology", "does"], sampleParts, { min: 2, max: 9 }, ["icon"]),
    links: items(["from", "to", "says", "over"], sampleLinks, { min: 1, max: 12 }),
  },
  variants: [],
  spacing: { "space.200": "{space.100}" },
  advice: "Shorten a link label or split independent tool paths across slides that repeat the agent.",
  build: ({ title, path, elements, links }, kit, _form, width) => {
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
