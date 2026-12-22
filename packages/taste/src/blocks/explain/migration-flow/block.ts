import { BlockPropertyError, counts, filled, items, names, advise, quote } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  pathRead,
  buildStageBlock,
  lanesInOrder,
  stageFormOf,
  stageSize,
  type StageBlock,
  type StageInput,
  stageFills,
  stagePosterFills,
} from "../../../families/pipelines/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const parts = [
  {
    name: "orders",
    layer: "On premises",
    lane: "Before cutover",
    type: "Source",
    technology: "Oracle Database 19c",
    does: "Serves the app, 2.1 terabytes",
    icon: "lucide/server",
  },
  {
    name: "AWS DMS",
    layer: "Migration tool",
    lane: "Before cutover",
    type: "Migration tool",
    technology: "Database Migration Service (DMS)",
    does: "Full load, then sync",
    icon: "lucide/arrow-right-left",
  },
  {
    name: "orders replica",
    layer: "Cloud target",
    lane: "Before cutover",
    type: "Target",
    technology: "Aurora PostgreSQL",
    does: "In sync until cutover",
    icon: "lucide/database",
  },
  {
    name: "orders primary",
    layer: "Cloud target",
    lane: "After cutover",
    type: "Live",
    technology: "Aurora PostgreSQL",
    does: "Serves the orders app",
    icon: "lucide/database",
  },
] satisfies readonly ZonePart[]

const links = [
  { from: "orders", to: "AWS DMS", says: "Reads redo logs", over: "LogMiner" },
  { from: "AWS DMS", to: "orders replica", says: "Applies changes", over: "stream" },
  { from: "orders replica", to: "orders primary", says: "Cutover: repoint app", over: "endpoint" },
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `migration-flow: ${note}`)
}
const wish = (field: string, note: string) => advise(field, "block-form", note)

const roles = counts({ stages: 3 })
const elsewhere =
  "For general data movement, use data-pipeline. To compare current and target architectures, use migration-current-target"
const tool = (part: ZonePart) => /\b(migration|replication) tool\b/i.test(part.type)
const live = (part: ZonePart) => /^live$/i.test(part.type.trim())

function move(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  const stages = [...new Set(elements.map(({ layer }) => layer.trim()))]
  if (stages.length !== roles.stages)
    wish(
      "elements",
      `${String(stages.length)} stages are given, and a migration reads best with three: the source, the migration or replication tool, then the cloud target. ${elsewhere}.`,
    )
  const target = stages.at(-1)!
  const named = new Map(elements.map((part) => [part.name.trim(), part]))
  const tools = elements.filter(tool)
  if (tools.length === 0)
    wish("elements", `no part has type Migration tool. Set it on the tool that moves the data. ${elsewhere}.`)
  for (const { name, does } of tools)
    if (does.trim() === "")
      wish(
        "elements",
        `${quote(name)} does not name its transfer mode. Put it in does, such as "Full load, then sync".`,
      )
  const lanes = [...new Set(elements.map(({ lane }) => lane?.trim() ?? ""))]
  if (lanes.includes("") || lanes.length !== 2)
    wish(
      "elements",
      "a cutover reads best in two lanes: the replication path first, then the live destination. Name them, such as Before cutover and After cutover.",
    )
  const destinations = elements.filter(live)
  if (
    destinations.length === 0 ||
    destinations.some((part) => part.layer.trim() !== target || (part.lane?.trim() ?? "") !== lanes.at(-1))
  )
    wish(
      "elements",
      `type Live reads best on the destination in service after cutover. Set it on a part in ${target}, in the last lane.`,
    )
  const cutovers = flows.filter(({ from, to }) => {
    const [source, destination] = [named.get(from.trim()), named.get(to.trim())]
    return source !== undefined && destination !== undefined && live(destination) && !live(source)
  })
  if (cutovers.length === 0 || cutovers.some(({ from }) => named.get(from.trim())?.layer.trim() !== target))
    wish(
      "links",
      `no link shows the replicated target becoming the live destination. Link them in ${target} and say the action, such as "Cutover: repoint app". ${elsewhere}.`,
    )
}

const highlighted = { tone: "light", emphasis: "emphasised" } as const
const quiet = { tone: "quiet" } as const

const slide = counts({ stages: 3, across: 4, elements: 10, links: 12 })
const poster = counts({ stages: 3, across: 8, elements: 18, links: 24, zones: 6 })

const spec: StageBlock = {
  frame: "Migration",
  refuse,
  slide,
  poster,
  splitBy: () =>
    "To fit it, split the move by workload or migration wave, with source, tool, target and cutover in each",
  cardStyle: (part) => (live(part) ? highlighted : quiet),
  key: [],
  minimum: { w: "{sizing.migrationFlow.minimum.w}", h: "{sizing.migrationFlow.minimum.h}" },
  sizes: (kit) => ({
    gutterLimit: kit.number("{sizing.migrationFlow.gutter}"),
    inset: kit.number("{sizing.migrationFlow.inset}"),
    cardFloor: kit.number("{sizing.migrationFlow.card}"),
    rowGap: kit.number("{sizing.migrationFlow.rowGap}"),
  }),
  drops: true,
}

const formOf = stageFormOf(slide)

export const migrationFlow = defineBlock({
  name: "migration-flow",
  evidence: ["A workload moved through a migration tool to its cloud target and cutover"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Move a named workload from source through a migration tool to its cloud target and cutover.",
  guidance:
    "Use to show how one workload or dataset moves to the cloud. Name three stages in order through elements.layer: the source, the migration or replication tool, then the cloud target. Name each source and target system with its technology. Set type to Migration tool on each tool and name its transfer mode in its does, such as Full load, then sync. Put the replication path in the first lane and the live destination in a second lane, such as Before cutover and After cutover. Set type to Live on the destination in service after cutover, and link the replicated target straight down to it with the action that makes it live in says, such as Cutover: repoint app. Use two words or more in says, and use over for how it travels. Size auto turns a larger move, up to 18 parts, into a poster on a wide slide. For general data movement use data-pipeline; to compare current and target architectures use migration-current-target. Write the finding the move shows in title. List the parts of the one relationship to light in path, in order, or set path to [] to light none; a path naming no part lights the cutover.",
  layout: "graph",
  leastWhenNarrow: true,
  fill: (props, kit) =>
    formOf(props) === "poster" ? stagePosterFills(kit) : stageFills(kit, props.elements, props.links, props),
  fitWidth: true,
  formOf,
  minimum: { w: "{sizing.migrationFlow.minimum.w}", h: "{sizing.migrationFlow.minimum.h}" },
  props: {
    size: stageSize,
    title: filled("Oracle serves orders until the app is repointed"),
    path: names(["orders replica", "orders primary"], { min: 0, max: 6, deferMax: true }),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      parts,
      { min: 4, max: poster.elements, deferMax: true, least: 2 },
      ["icon", "lane"],
    ),
    links: items(["from", "to", "says", "over"], links, { min: 3, max: poster.links, deferMax: true, least: 1 }),
  },
  variants: [],
  advice: "Shorten a link label or split the move by workload or migration wave.",
  build: (input, kit, _form, width) => {
    pathRead(input.path)
    move(input.elements, input.links)
    const details = kit.number("{sizing.migrationFlow.details}") > 0
    const elements = input.elements.map((part) => ({
      ...part,
      ...(details ? {} : tool(part) ? { technology: "" } : { does: "" }),
    }))
    const destinations = new Set(input.elements.filter(live).map(({ name }) => name.trim()))
    const cardStyle = (part: ZonePart) => (destinations.has(part.name.trim()) ? highlighted : quiet)
    const named = new Map(input.elements.map((part) => [part.name.trim(), part]))
    const cutover = ({ to }: ZoneLink) => {
      const target = named.get(to.trim())
      return target !== undefined && live(target)
    }
    return buildStageBlock(
      {
        ...spec,
        slide: { ...slide, stages: slide.stages + 1 },
        poster: { ...poster, stages: poster.stages + 1 },
        cardStyle,
        lit: () => cutover,
      },
      {
        ...input,
        elements: lanesInOrder(elements, () => "Release"),
      } as StageInput,
      kit,
      width,
    )
  },
})
