import { sameValue } from "@airdesign/doom"
import { BlockPropertyError, filled, items, quote } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { linkKey } from "../../../families/labels/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { stageLayout } from "../../../families/pipelines/index.js"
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
    does: "Screens prompts",
    icon: "aws/bedrock",
  },
  {
    name: "Session memory",
    layer: "Inputs",
    type: "Memory",
    technology: "DynamoDB",
    does: "Keeps order history",
    icon: "aws/dynamodb",
  },
  {
    name: "Support agent",
    layer: "Agent",
    type: "Agent",
    technology: "AgentCore",
    does: "Decides next step",
    icon: "aws/bedrock-agentcore",
  },
  {
    name: "Reasoning model",
    layer: "Model and tools",
    type: "Model",
    technology: "Claude",
    does: "Plans each step",
    icon: "aws/bedrock",
  },
  {
    name: "Order lookup",
    layer: "Model and tools",
    type: "Tool",
    technology: "AWS Lambda",
    does: "Gets order status",
    icon: "aws/lambda",
  },
] satisfies readonly ZonePart[]

const sampleLinks = [
  { from: "Support chat", to: "Content filter", says: "Chat prompt", over: "HTTPS" },
  { from: "Content filter", to: "Support agent", says: "Screened prompt", over: "AgentCore" },
  { from: "Session memory", to: "Support agent", says: "Gets order history", over: "DynamoDB" },
  { from: "Support agent", to: "Reasoning model", says: "Plan request", over: "Bedrock" },
  { from: "Support agent", to: "Order lookup", says: "Order ID call", over: "Lambda" },
  { from: "Order lookup", to: "Support agent", says: "Order status result", over: "Lambda" },
  { from: "Support agent", to: "Session memory", says: "Saves order history", over: "DynamoDB" },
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

function system(elements: readonly ZonePart[], flows: readonly ZoneLink[], width: number, kit: Kit) {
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
      parts: elements,
      links: flows,
      width,
      limits: {
        most: kit.number("{sizing.agentArchitecture.stages}"),
        across: kit.number("{sizing.agentArchitecture.partsPerStage}"),
      },
      cardStyle: () => ({ tone: "quiet" }),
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
    "Use for what one AI agent is made of. Give exactly one part type Agent, and others type Model, Tool, Memory or Guardrail. Optionally give the app the prompt comes from type Channel and link it to the guardrail. List stages left to right in elements.layer: inputs such as the channel, the guardrail and memory, the agent, then its model and tools. Link the agent to every capability, return each tool result and memory write to the bottom card of its stage, and put the guardrail on the exchange it checks. Use two words or more in says for the call, result, read or write, and over for how it travels. For two or more deciding agents, use multi-agent-system. For retrieval over an indexed corpus, use rag-pipeline. Write the finding in title.",
  layout: "graph",
  fitWidth: true,
  minimum: { w: "{sizing.agentArchitecture.minimum.w}", h: "{sizing.agentArchitecture.minimum.h}" },
  props: {
    title: filled("Support agent alone calls its model, memory and tool"),
    elements: items(["name", "layer", "type", "technology", "does"], sampleParts, { min: 2, max: 9 }, ["icon"]),
    links: items(["from", "to", "says", "over"], sampleLinks, { min: 1, max: 12 }),
  },
  variants: [],
  spacing: { "space.200": "{space.100}" },
  advice: "Shorten a link label or split independent tool paths across slides that repeat the agent.",
  build: ({ title, elements, links }, kit, _form, width) => {
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.agentArchitecture.minimum.w}"), width ?? body))
    const entry = new Set(sampleParts.filter(channel).map(({ name }) => name))
    const sampled = kit.number("{sizing.agentArchitecture.entry}") === 0 && sameValue(elements, sampleParts)
    const child = sampled
      ? system(
          elements.filter(({ name }) => !entry.has(name)),
          links.filter(({ from, to }) => !entry.has(from) && !entry.has(to)),
          w,
          kit,
        )
      : system(elements, links, w, kit)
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
          { part: "swatch", props: { mark: "part" }, words: "Part" },
          { part: "swatch", props: { mark: "group" }, words: "Stage" },
          { part: "arrow", words: linkKey("Link: what moves,", "protocol in bold") },
        ],
      },
      aligned,
    )
    return {
      type: "frame",
      name: "Agent architecture",
      props: {
        box: { x: 0, y: 0, w, h: kit.number("{layout.region.body.h}"), rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "column",
          gap: kit.space("{space.200}"),
          padding: { t: 0, r: 0, b: 0, l: 0 },
          align: "center-center",
        },
      },
      children: [heading, child, key],
    }
  },
})
