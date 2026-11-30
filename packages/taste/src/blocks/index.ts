import {
  type End,
  type NodeId,
  type Props,
  type Theme,
  type TreeNode,
  boundValue,
  doomFromTree,
  layoutProblems,
  measureWith,
  resolveSlide,
  slidesOf,
} from "@airdesign/doom"
import { BlockPropertyError, type Schema, type Swap } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { kitFor } from "../parts/index.js"
import { bindingProblem, resolveProps } from "../pieces.js"
import { problemRules } from "../problem-rules.js"
import { variablesOf } from "../variables.js"
import { architecture } from "./architecture.js"
import { agenda } from "./agenda.js"
import { area } from "./area.js"
import { bar } from "./bar.js"
import { beforeAndAfter } from "./before-and-after.js"
import { causeAndEffect } from "./cause-and-effect.js"
import type { Room } from "./definition.js"
import { column } from "./column.js"
import { checklist } from "./checklist.js"
import { columnWithLine } from "./column-with-line.js"
import { comparison } from "./comparison.js"
import { compositionBar } from "./composition-bar.js"
import { contact } from "./contact.js"
import { customerQuote } from "./customer-quote.js"
import { cycle } from "./cycle.js"
import { decisionsNeeded } from "./decisions-needed.js"
import { doAndDont } from "./do-and-dont.js"
import { driverEquation } from "./driver-equation.js"
import { heroPicture } from "./hero-picture.js"
import { flowchart } from "./flowchart.js"
import { funnel } from "./funnel.js"
import { howItWorks } from "./how-it-works.js"
import { issueTree } from "./issue-tree.js"
import { keyboardShortcuts } from "./keyboard-shortcuts.js"
import { kpi } from "./kpi.js"
import { kpiWithTrend } from "./kpi-with-trend.js"
import { layers } from "./layers.js"
import { line } from "./line.js"
import { list } from "./list.js"
import { messageWithSupport } from "./message-with-support.js"
import { milestones } from "./milestones.js"
import { nextSteps } from "./next-steps.js"
import { type Need, needs } from "./needs.js"
import { nowNextLater } from "./now-next-later.js"
import { numberWithPicture } from "./number-with-picture.js"
import { optionsTable } from "./options-table.js"
import { orgChart } from "./org-chart.js"
import { phases } from "./phases.js"
import { pictureGrid } from "./picture-grid.js"
import { pie } from "./pie.js"
import { pictureAndText } from "./picture-and-text.js"
import { pictureWithCaption } from "./picture-with-caption.js"
import { planTable } from "./plan-table.js"
import { problemAndSolution } from "./problem-and-solution.js"
import { processFlow } from "./process-flow.js"
import { progressBars } from "./progress-bars.js"
import { prosAndCons } from "./pros-and-cons.js"
import { rankedList } from "./ranked-list.js"
import { recommendation } from "./recommendation.js"
import { roadmap } from "./roadmap.js"
import { scorecard } from "./scorecard.js"
import { screenshot } from "./screenshot.js"
import { shareBox } from "./share-box.js"
import { stackedColumn } from "./stacked-column.js"
import { statement } from "./statement.js"
import { statStrip } from "./stat-strip.js"
import { swot } from "./swot.js"
import { table } from "./table.js"
import { takeaways } from "./takeaways.js"
import { theAsk } from "./the-ask.js"
import { timeline } from "./timeline.js"
import { twoByTwo } from "./two-by-two.js"
import { waterfall } from "./waterfall.js"

const definitions = [
  agenda,
  architecture,
  area,
  bar,
  beforeAndAfter,
  causeAndEffect,
  checklist,
  column,
  columnWithLine,
  comparison,
  compositionBar,
  contact,
  customerQuote,
  cycle,
  decisionsNeeded,
  doAndDont,
  driverEquation,
  heroPicture,
  flowchart,
  funnel,
  howItWorks,
  issueTree,
  keyboardShortcuts,
  kpi,
  kpiWithTrend,
  layers,
  line,
  list,
  messageWithSupport,
  milestones,
  nextSteps,
  nowNextLater,
  numberWithPicture,
  optionsTable,
  orgChart,
  phases,
  pie,
  pictureAndText,
  pictureGrid,
  pictureWithCaption,
  planTable,
  problemAndSolution,
  processFlow,
  progressBars,
  prosAndCons,
  rankedList,
  recommendation,
  roadmap,
  scorecard,
  screenshot,
  shareBox,
  stackedColumn,
  statement,
  statStrip,
  swot,
  table,
  takeaways,
  theAsk,
  timeline,
  twoByTwo,
  waterfall,
]
const registered: ReadonlyMap<string, (typeof definitions)[number]> = new Map(
  definitions.map((definition) => [definition.name, definition]),
)

export function blocks() {
  return definitions.map(({ name, need, purpose, layout, fills, minimum, minimumOf, forms, props, variants }) => ({
    name,
    need,
    purpose,
    layout,
    ...(fills === undefined ? {} : { fills }),
    minimum,
    forms: forms.map((form) => ({ form, minimum: minimumOf(form) })),
    props: Object.fromEntries(
      Object.entries(props).map(([key, { type, default: value }]) => [key, { type, default: value }]),
    ),
    variants,
  }))
}

export function blockGuide(name: string) {
  const definition = registered.get(name)
  if (definition === undefined) return undefined
  const { frame } = definition.build({}, kitFor(definition))
  const { box: rawBox, sizing: rawSizing } = frame.props ?? {}
  const box = typeof rawBox === "object" ? rawBox : undefined
  const sizing = typeof rawSizing === "object" ? rawSizing : undefined
  const measure = (value: number | string | undefined) =>
    typeof value === "string" ? `\`${value.slice(1, -1)}\`` : `${String(value ?? 0)} px`
  const { w: least, h: lowest } = definition.minimum
  const minimum = `Width ${String(least)} px${lowest === undefined ? "" : `, height ${String(lowest)} px`}.`
  const width = sizing?.w === "hug" ? "fits the content" : measure(box?.w)
  const height = sizing?.h === "hug" ? "fits the content" : measure(box?.h)
  const properties = Object.entries(definition.props).map(
    ([key, { type, default: value }]) => `- \`${key}\` (${type}). Default \`${JSON.stringify(value)}\`.`,
  )
  const variants = definition.variants.length === 0 ? [] : ["", `Variants: ${definition.variants.join(", ")}.`]
  const guidance = definition.guidance === undefined ? [] : ["", definition.guidance]
  return {
    description: definition.purpose,
    markdown: [
      `# ${name}`,
      "",
      `${definition.purpose} Layout: ${definition.layout}.`,
      ...guidance,
      "",
      `Minimum box. ${minimum}`,
      `Default box. Width ${width}, height ${height}.`,
      "",
      "## Properties",
      "",
      ...properties,
      ...variants,
    ].join("\n"),
  }
}

const isNeed = (name: string): name is Need => Object.hasOwn(needs, name)

export function needGuide(name: string) {
  if (!isNeed(name)) return undefined
  const held = definitions.filter((definition) => definition.need === name)
  return {
    description: needs[name],
    markdown: [
      `# ${name[0]!.toUpperCase()}${name.slice(1)}`,
      "",
      needs[name],
      "",
      'Read a block\'s properties with `airdesign_read_skill({ name: "kit/<block>" })`, then place it with `insert({ kind: "block", block, parent, box?, ...props })`.',
      "",
      ...(held.length === 0
        ? ["No blocks yet."]
        : held.map(({ name: block, layout, purpose }) => `- \`${block}\` (${layout}). ${purpose}`)),
    ].join("\n"),
  }
}

export function needMap(): string {
  return Object.entries(needs)
    .map(([need, when]) => {
      const count = definitions.filter((definition) => definition.need === need).length
      return `- \`kit/${need}\` (${String(count)} ${count === 1 ? "block" : "blocks"}). ${when}`
    })
    .join("\n")
}

export function partsOf(name: string): readonly string[] {
  const definition = registered.get(name)
  if (definition === undefined) return []
  const used = new Set<string>()
  definition.build(
    {},
    kitFor(definition, (part) => used.add(part)),
  )
  return [...used]
}

type Settable = Exclude<NonNullable<TreeNode["props"]>, (...args: never[]) => unknown>
type Ids = Readonly<Record<string, NodeId>>

const joinedLayers = (props: Settable | undefined): readonly string[] =>
  props?.geometry?.kind === "line"
    ? [props.geometry.start, props.geometry.end].flatMap((end) => ("node" in end ? [end.node] : []))
    : []

function joining(props: Settable): NonNullable<TreeNode["props"]> {
  const geometry = props.geometry
  if (geometry?.kind !== "line") return props
  const end = (at: End, ids: Ids): End => ("node" in at ? { ...at, node: ids[at.node]! } : at)
  return (ids: Ids) => ({
    ...props,
    geometry: { ...geometry, start: end(geometry.start, ids), end: end(geometry.end, ids) },
  })
}

function resolved(node: TemplateNode, bind: (name: string, field: readonly string[]) => unknown): TreeNode {
  const children = node.children ?? []
  const names = new Set(children.map((child) => child.name))
  if (names.has("") || names.size !== children.length) throw new Error(`${node.name}: give each child a unique name`)
  return {
    type: node.type,
    name: node.name,
    props: joining(resolveProps(node.props ?? {}, bind) as Settable),
    ...(node.children === undefined ? {} : { children: children.map((child) => resolved(child, bind)) }),
  }
}

function checkJoins(frame: TemplateNode): void {
  const all: TemplateNode[] = []
  const walk = (each: TemplateNode) => {
    all.push(each)
    each.children?.forEach(walk)
  }
  walk(frame)
  const counts = new Map<string, number>()
  for (const { name } of all) counts.set(name, (counts.get(name) ?? 0) + 1)
  for (const each of all)
    for (const layer of joinedLayers(each.props as Settable))
      if (counts.get(layer) !== 1)
        throw new BlockPropertyError(
          "props",
          `${frame.name}: ${each.name} joins ${layer}, which ${counts.has(layer) ? "names more than one layer" : "names no layer"}`,
        )
}

type Deck = { readonly theme: Theme; readonly size: Props["size"] }
type Definition = (typeof definitions)[number]

const estimate = measureWith({})

function spellingDistance(from: string, to: string): number {
  let previous = Array.from({ length: to.length + 1 }, (_, at) => at)
  for (let row = 1; row <= from.length; row += 1) {
    const current = [row]
    for (let column = 1; column <= to.length; column += 1)
      current[column] = Math.min(
        previous[column]! + 1,
        current[column - 1]! + 1,
        previous[column - 1]! + (from[row - 1] === to[column - 1] ? 0 : 1),
      )
    previous = current
  }
  return previous[to.length]!
}

function closestBlocks(name: string): readonly string[] {
  const ranked = definitions
    .map((each) => ({ name: each.name, distance: spellingDistance(name, each.name) }))
    .sort((left, right) => left.distance - right.distance)
  const best = ranked[0]!.distance
  return ranked
    .slice(0, 2)
    .filter(({ distance }) => distance <= best + 1)
    .map((each) => each.name)
}

const kitSkill = 'airdesign_read_skill({ name: "kit" }) lists every block.'

function definitionOf(name: unknown): Definition {
  const definition = typeof name === "string" ? registered.get(name) : undefined
  if (definition !== undefined) return definition
  if (typeof name !== "string" || name === "") throw new BlockPropertyError("block", `Name a block. ${kitSkill}`)
  throw new BlockPropertyError(
    "block",
    `No block has that name. The closest spelling is ${closestBlocks(name).join(" or ")}. ${kitSkill}`,
  )
}

export function resolvedTree(owner: string, frame: TemplateNode, { theme, size }: Deck): TreeNode {
  const variables = variablesOf(theme, size)
  checkJoins(frame)
  return resolved(frame, (key, field) => {
    if (field.join(".") === "text.chars") return `{${key}}`
    const problem = bindingProblem(key, field)
    if (problem !== undefined) throw new Error(`${owner} ${field.join(".")}: ${problem}`)
    const value = boundValue(variables, key, field.join("."))
    if (value === undefined) throw new Error(`${owner} names ${key}, which is not defined`)
    return value
  })
}

function drawing(definition: Definition, raw: unknown, deck: Deck) {
  const kit = kitFor(definition)
  return (form: string): TreeNode => {
    const { frame, props } = definition.build(raw, kit, form)
    const tree = resolvedTree(definition.name, frame, deck)
    const origin = { block: definition.name, props, ...(form === definition.forms[0] ? {} : { form }) }
    return { ...tree, props: { ...(tree.props as Settable), origin } }
  }
}

function problemsIn(tree: TreeNode, room: Room, { theme, size }: Deck): number {
  const props = tree.props as Settable
  const placed = { ...tree, props: { ...props, box: { ...props.box!, x: 0, y: 0, ...room } } }
  const { doom } = doomFromTree({ theme, size, slides: [{ name: "Room", children: [placed] }] })
  const slides = slidesOf(doom).map((slide) => slide.id)
  const [drawn] = resolveSlide(doom, slides[0]!, estimate)
  const pastTheBody = (drawn?.box.h ?? 0) > Number(variablesOf(theme, size)["layout.region.body.h"]) ? 1 : 0
  return layoutProblems(doom, slides, estimate, problemRules).length + pastTheBody
}

function fitted({ forms, minimumOf }: Definition, draw: (form: string) => TreeNode, room: Room, deck: Deck): TreeNode {
  if (forms.length === 1) return draw(forms[0]!)
  const holds = (form: string, tree: TreeNode) => {
    const { w, h = 0 } = minimumOf(form)
    const { box } = tree.props as Settable
    return (room.w ?? box?.w ?? 0) >= w && (room.h ?? box?.h ?? 0) >= h
  }
  let best: { readonly tree: TreeNode; readonly problems: number } | undefined
  for (const form of forms) {
    const tree = draw(form)
    const problems = holds(form, tree) ? problemsIn(tree, room, deck) : Infinity
    const narrowest = problems === Infinity && best?.problems === Infinity
    if (best === undefined || problems < best.problems || narrowest) best = { tree, problems }
    if (problems === 0) break
  }
  return best!.tree
}

function checked(definition: Definition, tree: TreeNode, room: Room, { theme, size }: Deck): TreeNode {
  definition.fit?.(tree, theme, variablesOf(theme, size), room)
  return tree
}

type NamedPicture = { readonly name: string; readonly field: string }

export function picturesOf(name: unknown, raw: unknown, assets: ReadonlyMap<string, string> = new Map()) {
  const schema: Schema | undefined = typeof name === "string" ? registered.get(name)?.props : undefined
  const named: NamedPicture[] = []
  const swap: Swap = (picture, field) => {
    named.push({ name: picture, field })
    return assets.get(picture) ?? picture
  }
  if (schema === undefined || typeof raw !== "object" || raw === null || Array.isArray(raw))
    return { named, props: raw }
  const props = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, schema[key]?.pictures?.(value, key, swap) ?? value]),
  )
  return { named, props }
}

export function block(name: unknown, raw: unknown, { room = {}, ...deck }: Deck & { readonly room?: Room }): TreeNode {
  const definition = definitionOf(name)
  return checked(definition, fitted(definition, drawing(definition, raw, deck), room, deck), room, deck)
}

export function rebuildOf(origin: Props["origin"], raw: unknown, { room, ...deck }: Deck & { readonly room: Room }) {
  const definition = definitionOf(origin.block)
  const given = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? { ...origin.props, ...raw } : raw
  const was = origin.form !== undefined && definition.forms.includes(origin.form) ? origin.form : definition.forms[0]!
  return {
    base: drawing(definition, origin.props, deck)(was),
    next: checked(definition, fitted(definition, drawing(definition, given, deck), room, deck), room, deck),
  }
}
