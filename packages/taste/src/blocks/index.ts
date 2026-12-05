import {
  type Doom,
  type End,
  type LayoutProblem,
  type NodeId,
  type Props,
  type Theme,
  type TreeNode,
  type Variables,
  boundValue,
  measureWith,
  numberVariable,
  propOf,
  resolveSlide,
  resolveVariables,
  slideLayoutProblems,
} from "@airdesign/doom"
import { BlockPropertyError, type Schema, type Swap } from "../block-props.js"
import { childrenOf, type TemplateNode } from "../block-tree.js"
import { type LineProblem, lineProblems } from "../line-problems.js"
import { kitFor } from "../parts/index.js"
import { bindingProblem, type ReadBinding, resolveProps } from "../pieces.js"
import { problemRules } from "../problem-rules.js"
import { newDeckTheme } from "../styles.js"
import { baseVariables, variablesOf } from "../variables.js"
import { definitions } from "./block-list.js"
import { guideVariantMinimums, resolvedMinimum } from "./block-minimums.js"
import { laidOut } from "./laid-out.js"
import type { Laid, Room } from "./define-block.js"
import { jobsOf } from "./slide-jobs.js"
import { keepTableSlots } from "./table-rebuild.js"

export const blockDefinitions: ReadonlyMap<string, (typeof definitions)[number]> = new Map(
  definitions.map((definition) => [definition.name, definition]),
)

let defaultVariables: Variables | undefined
const defaults = () => (defaultVariables ??= resolveVariables([baseVariables]).variables)

function listed(definition: Definition, variables: Variables, theme: Theme) {
  const { name, need, purpose, layout, fills, forms, props, variants, variantProps } = definition
  const kit = kitFor(definition, { theme, variables })
  const minimum = (form: string, raw?: unknown) => resolvedMinimum(definition.minimumOf(form, kit, raw), variables)
  return {
    name,
    need,
    jobs: jobsOf(name),
    purpose,
    layout,
    ...(fills === undefined ? {} : { fills }),
    minimum: minimum(forms.at(-1)!),
    forms: forms.map((form) => ({ form, minimum: minimum(form) })),
    props: Object.fromEntries(
      Object.entries(props).map(([key, { type, default: value }]) => [key, { type, default: value }]),
    ),
    variants,
    variantMinimums: variantProps.map(({ variant, props }) => ({
      variant,
      props,
      minimum: minimum(forms.at(-1)!, props),
    })),
  }
}

export function blocks(variables: Variables = defaults(), theme = newDeckTheme) {
  return definitions.map((definition) => listed(definition, variables, theme))
}

export function blockOf(name: string, variables: Variables = defaults(), theme = newDeckTheme) {
  const definition = blockDefinitions.get(name)
  return definition === undefined ? undefined : listed(definition, variables, theme)
}

export function blockGuide(name: string) {
  const definition = blockDefinitions.get(name)
  if (definition === undefined) return undefined
  const kit = kitFor(definition)
  const { frame } = definition.build({}, kit)
  const { box: rawBox, sizing: rawSizing } = frame.props ?? {}
  const box = typeof rawBox === "object" ? rawBox : undefined
  const sizing = typeof rawSizing === "object" ? rawSizing : undefined
  const measure = (value: number | string | undefined) =>
    typeof value === "string" ? `\`${value.slice(1, -1)}\`` : `${String(value ?? 0)} px`
  const { w: least, h: lowest } = resolvedMinimum(definition.minimumOf(definition.forms.at(-1)!, kit), defaults())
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
      ...guideVariantMinimums(definition, (theme, variables) => kitFor(definition, { theme, variables })),
    ].join("\n"),
  }
}

export function partsOf(
  name: string,
  props: unknown = {},
  observe: (part: string, props: unknown) => void = () => {},
): readonly string[] {
  const definition = blockDefinitions.get(name)
  if (definition === undefined) return []
  const used = new Set<string>()
  definition.build(
    props,
    kitFor(definition, {
      used: (part, owner, props) => {
        if (owner !== "legend" || part !== "label") {
          used.add(part)
          observe(part, props)
        }
      },
    }),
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

function resolved(node: TemplateNode, bind: ReadBinding): TreeNode {
  const children = childrenOf(node)
  const names = new Set(children.map((child) => child.name))
  if (names.has("") || names.size !== children.length) throw new Error(`${node.name}: give each child a unique name`)
  return {
    type: node.type,
    name: node.name,
    ...(node.key === undefined ? {} : { key: node.key }),
    props: joining(resolveProps(node.props ?? {}, bind) as Settable),
    ...(node.children === undefined ? {} : { children: children.map((child) => resolved(child, bind)) }),
  }
}

function checkJoins(frame: TemplateNode): void {
  const all: TemplateNode[] = []
  const walk = (each: TemplateNode) => {
    all.push(each)
    childrenOf(each).forEach(walk)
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

type Deck = { readonly theme: Theme; readonly size: Props["size"]; readonly free?: number }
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
    .sort((left, right) => left.distance - right.distance || (left.name < right.name ? -1 : 1))
  const best = ranked[0]!.distance
  return ranked
    .slice(0, 2)
    .filter(({ distance }) => distance <= best + 1)
    .map((each) => each.name)
}

const kitSkill = 'airdesign_read_skill({ name: "kit" }) lists every block.'

function definitionOf(name: unknown): Definition {
  const definition = typeof name === "string" ? blockDefinitions.get(name) : undefined
  if (definition !== undefined) return definition
  if (typeof name !== "string" || name === "") throw new BlockPropertyError("block", `Name a block. ${kitSkill}`)
  throw new BlockPropertyError(
    "block",
    `No block has that name. The closest spelling is ${closestBlocks(name).join(" or ")}. ${kitSkill}`,
  )
}

function resolvedWith(owner: string, frame: TemplateNode, variables: Variables): TreeNode {
  checkJoins(frame)
  const partBindings: Readonly<Record<string, string | undefined>> | undefined =
    blockDefinitions.get(owner)?.partBindings
  return resolved(frame, (key, field) => {
    const path = field.join(".")
    if (path === "text.chars") return { name: key, value: `{${key}}` }
    const binding = partBindings?.[key] ?? key
    const local = binding.startsWith("part.") ? `part.${owner}.${binding.slice("part.".length)}` : binding
    const name = Object.hasOwn(variables, local) ? local : binding
    const problem = bindingProblem(name, field)
    if (problem !== undefined) throw new Error(`${owner} ${field.join(".")}: ${problem}`)
    const value = boundValue(variables, name, path)
    if (value === undefined) throw new Error(`${owner} names ${name}, which is not defined`)
    return { name, value }
  })
}

export function resolvedTree(owner: string, frame: TemplateNode, { theme, size }: Deck): TreeNode {
  return resolvedWith(owner, frame, variablesOf(theme, size))
}

export function linkedTree(
  definition: Definition,
  { frame, props, chosenForm }: ReturnType<Definition["build"]>,
  form: string,
  variables: Variables,
  placementVariables: Variables = variables,
): TreeNode {
  const advice = definition.bodyWidthAdvice
  const tree = resolvedWith(definition.name, frame, variables)
  const sizing = (tree.props as Settable).sizing
  if (advice !== undefined && sizing?.minW !== undefined) {
    const width = numberVariable(placementVariables, "layout.region.body.w")
    if (sizing.minW > width) throw new BlockPropertyError(advice.field, `${definition.name}: ${advice.note}`)
  }
  const picked = chosenForm ?? form
  const origin = { block: definition.name, props, ...(picked === definition.forms[0] ? {} : { form: picked }) }
  return { ...tree, props: { ...(tree.props as Settable), origin } }
}

type Draw = (form: string, width?: number) => TreeNode

function drawing(definition: Definition, raw: unknown, deck: Deck): Draw {
  const variables = variablesOf(deck.theme, deck.size)
  const kit = kitFor(definition, { theme: deck.theme, variables })
  return (form, width) => linkedTree(definition, definition.build(raw, kit, form, width), form, variables)
}

type Measured = Laid & { readonly fault: string | undefined }
type Choice = { readonly tree: TreeNode; readonly laid?: Measured }

const px = (value: number) => `${String(Math.ceil(value))} px`

function layerName(fold: Doom, id: NodeId): string {
  const name = propOf(fold.nodes.get(id), "name")
  return name === undefined || name === "" ? "a layer" : `"${name}"`
}

type ContentProblem = Exclude<LayoutProblem, { readonly code: "low-contrast" | "small-text" }>

const causedByContent = (problem: LayoutProblem): problem is ContentProblem =>
  problem.code !== "low-contrast" && problem.code !== "small-text"

function problemWords(fold: Doom, problem: ContentProblem | LineProblem): string {
  const it = layerName(fold, problem.node)
  switch (problem.code) {
    case "overflow":
      return problem.ellipsis === undefined
        ? `the words in ${it} need ${px(problem.need)} of ${problem.side === "w" ? "width" : "height"} and it holds ${px(problem.room)}`
        : `the words in ${it} are cut short to fit`
    case "overlap":
      return `${it} overlaps ${layerName(fold, problem.with)}`
    case "line-crosses-text":
      if (problem.with === problem.node)
        return problem.part === "bar"
          ? `a segment of ${it} crowds its own label`
          : `the arrowhead on ${it} crowds its own label`
      if (problem.part === "bar") return `${layerName(fold, problem.with)} crowds the label on ${it}`
      return `${layerName(fold, problem.with)} crosses ${it}`
    case "line-behind-box":
      return `${it} runs through ${layerName(fold, problem.with)}`
    case "line-crossing":
      return `${it} crosses ${layerName(fold, problem.with)}`
    case "line-bends":
      return `${it} bends ${String(problem.count)} times and can bend at most twice`
    case "line-corner":
      return `${it} joins ${layerName(fold, problem.with)} at a corner`
    case "rule-crosses-text":
      return `${layerName(fold, problem.with)} runs through ${it}`
    case "off-slide":
      return `${it} runs past the slide's edge`
    case "lone-word":
      return `${it} leaves one word alone on its last line`
    case "broken-word":
      return `${it} breaks "${problem.word}" across two lines`
  }
}

function fillsOf(tree: TreeNode, definition: Definition) {
  return (tree.props as Settable).origin?.form === "poster" ? "slide" : definition.fills
}

function limitOf(fills: Definition["fills"], variables: Variables) {
  const [w, h, name] =
    fills === "slide"
      ? ["layout.slide.w", "layout.slide.h", "the slide"]
      : ["layout.region.body.w", "layout.region.body.h", "a slide's body"]
  return { w: Number(variables[w]), h: Number(variables[h]), name }
}

function faultIn(
  { doom: fold, drawn, variables }: Laid,
  slide: NodeId,
  fills: Definition["fills"],
  checkLines: Definition["checkLines"],
  free = Infinity,
) {
  const whole = limitOf(fills, variables)
  const limit = free < whole.h ? { h: free, name: "the free area" } : whole
  if (drawn.box.h > limit.h) return `this needs ${px(drawn.box.h)} of height and ${limit.name} holds ${px(limit.h)}`
  const first =
    slideLayoutProblems(fold, slide, [drawn], estimate, problemRules).find(causedByContent) ??
    (checkLines === true ? lineProblems(fold, [drawn])[0] : undefined)
  return first === undefined ? undefined : problemWords(fold, first)
}

function measured(tree: TreeNode, room: Room, { theme, size, free }: Deck, definition: Definition): Measured {
  const props = tree.props as Settable
  const placed = { ...tree, props: { ...props, box: { ...props.box!, x: 0, y: 0, ...room } } }
  const { doom: fold, slides } = laidOut(definition.name, placed, { theme, size })
  const [drawn] = resolveSlide(fold, slides[0]!, estimate)
  const laid = { doom: fold, drawn: drawn!, variables: variablesOf(theme, size) }
  return { ...laid, fault: faultIn(laid, slides[0]!, fillsOf(tree, definition), definition.checkLines, free) }
}

function chooser(definition: Definition, draw: Draw, deck: Deck) {
  const { forms } = definition
  const drawn = new Map<string, TreeNode>()
  return (room: Room): Choice => {
    const width = definition.fitWidth === true ? room.w : undefined
    const treeOf = (form: string) => {
      const key = width === undefined ? form : `${form}/${String(width)}`
      return drawn.get(key) ?? drawn.set(key, draw(form, width)).get(key)!
    }
    let tried: Choice | undefined
    for (const form of forms) {
      const tree = treeOf(form)
      const { sizing } = tree.props as Settable
      if ((room.w ?? Infinity) < (sizing?.minW ?? 0) || (room.h ?? Infinity) < (sizing?.minH ?? 0)) continue
      const laid = measured(tree, room, deck, definition)
      tried = { tree, laid }
      if (laid.fault === undefined) return tried
    }
    return tried ?? { tree: treeOf(forms.at(-1)!) }
  }
}

function widthThatFits(
  choose: (room: Room) => Choice,
  room: Room,
  from: number,
  widest: number,
  { step, halvings }: { readonly step: number; readonly halvings: number },
) {
  const fits = (w: number) => {
    const { laid } = choose({ ...room, w })
    return laid !== undefined && laid.fault === undefined
  }
  if (from >= widest || !fits(widest)) return undefined
  let [short, enough] = [from, widest]
  const stopAt = Math.max(1, step)
  for (let left = halvings; left > 0 && enough - short > stopAt; left -= 1) {
    const middle = Math.round((short + enough) / 2)
    if (fits(middle)) enough = middle
    else short = middle
  }
  return enough
}

function fitted(definition: Definition, draw: Draw, room: Room, deck: Deck): TreeNode {
  const choose = chooser(definition, draw, deck)
  const { tree, laid } = choose(room)
  const width = (tree.props as Settable).sizing?.minW ?? 0
  const variables = variablesOf(deck.theme, deck.size)
  if ((room.w ?? Infinity) < width) {
    const kit = kitFor(definition, { theme: deck.theme, variables })
    const minimum = resolvedMinimum(definition.minimumOf(definition.forms.at(-1)!, kit), variables)
    if (width > minimum.w)
      throw new BlockPropertyError(
        "box.w",
        `${definition.name}: give a box at least ${px(width)} wide for these items. ${definition.advice ?? "Use fewer items."}`,
      )
  }
  if (laid === undefined) return tree
  definition.fit?.(laid)
  const limit = limitOf(fillsOf(tree, definition), laid.variables)
  if (width > limit.w)
    throw new BlockPropertyError(
      "box",
      `${definition.name}: this needs ${px(width)} of width and ${limit.name} holds ${px(limit.w)}. ${definition.advice ?? "Use fewer items."}`,
    )
  if (laid.fault !== undefined) {
    const at = Math.round(room.w ?? (tree.props as Settable).box?.w ?? 0)
    const wider = widthThatFits(choose, room, at, limit.w, {
      step: Number(variables["sizing.blockFit.widthStep"]),
      halvings: Number(variables["sizing.blockFit.halvings"]),
    })
    const shorter = Object.values(definition.props).some(({ default: value }) => Array.isArray(value))
      ? "Use shorter text or fewer items"
      : "Use shorter text"
    const fix = wider === undefined ? `${shorter}.` : `${shorter}, or a box at least ${String(wider)} px wide.`
    const own = definition.advice === undefined ? "" : ` ${definition.advice}`
    throw new BlockPropertyError("box", `${definition.name}: at ${String(at)} px wide ${laid.fault}. ${fix}${own}`)
  }
  return tree
}

type NamedPicture = { readonly name: string; readonly field: string }

export function picturesOf(name: unknown, raw: unknown, assets: ReadonlyMap<string, string> = new Map()) {
  const schema: Schema | undefined = typeof name === "string" ? blockDefinitions.get(name)?.props : undefined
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
  return fitted(definition, drawing(definition, raw, deck), room, deck)
}

export function rebuildOf(origin: Props["origin"], raw: unknown, { room, ...deck }: Deck & { readonly room: Room }) {
  const definition = definitionOf(origin.block)
  const given = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? { ...origin.props, ...raw } : raw
  const was = origin.form !== undefined && definition.forms.includes(origin.form) ? origin.form : definition.forms[0]!
  const base = drawing(definition, origin.props, deck)(was, definition.fitWidth === true ? room.w : undefined)
  const next = fitted(definition, drawing(definition, given, deck), room, deck)
  return keepTableSlots(origin, base, next)
}
