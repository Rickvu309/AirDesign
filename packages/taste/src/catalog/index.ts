import {
  type DeckValues,
  type End,
  type NodeId,
  type Props,
  type Theme,
  type TreeNode,
  type Variables,
  boundValue,
  measureWith,
  numberVariable,
  resolveSlide,
  resolveVariables,
  slideLayoutProblems,
} from "@airdesign/doom"
import { BlockPropertyError, type Schema, type Swap } from "../tree/index.js"
import { childrenOf, type TemplateNode } from "../tree/index.js"
import { lineProblems } from "../line-problems.js"
import { kitFor } from "../parts/index.js"
import { bindingProblem, type ReadBinding, resolveProps } from "../pieces.js"
import { problemRules } from "../problem-rules.js"
import { newDeckTheme } from "../variables/index.js"
import { baseVariables, variablesOf } from "../variables/index.js"
import { firstFilled, fitsRoom } from "./fill-levels.js"
import { widthThatFits } from "./width-that-fits.js"
import type { definitions } from "./block-list.js"
import { blockDefinitions, definitionNamed, isRetired } from "./block-names.js"
import { guideOf } from "./block-guide.js"
import { resolvedMinimum } from "./block-minimums.js"
import { laidOut } from "./laid-out.js"
import type { Laid, Room } from "../families/kit/index.js"
import { heightNote, routeNote, type Verdict } from "./block-advice.js"
import { nearFit, squeezed } from "../families/kit/index.js"
import { causedByContent, problemWords, px } from "./problem-words.js"
import { jobsOf } from "../families/kit/index.js"
import { keepTableSlots } from "./table-rebuild.js"

export { blockDefinitions, definitionNamed, isRetired, loadBlocks, unloadedBlocks } from "./block-names.js"

let defaultVariables: Variables | undefined
const defaults = () => (defaultVariables ??= resolveVariables([baseVariables]).variables)

type Listed = ReturnType<typeof computeListed>

function computeListed(definition: Definition, variables: Variables, theme: Theme) {
  const { name, need, purpose, layout, fills, forms, props, variants, variantProps } = definition
  const kit = kitFor(definition, { theme, variables })
  const minimum = (form: string, raw?: unknown) => resolvedMinimum(definition.minimumOf(form, kit, raw), variables)
  return {
    name,
    need,
    jobs: jobsOf(definition.evidence),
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

type ListedCache = { readonly byName: Map<string, Listed>; all?: readonly Listed[] }
const listedByVariables = new WeakMap<Variables, WeakMap<Theme, ListedCache>>()

function listedCacheFor(variables: Variables, theme: Theme): ListedCache {
  let byTheme = listedByVariables.get(variables)
  if (byTheme === undefined) listedByVariables.set(variables, (byTheme = new WeakMap()))
  let cache = byTheme.get(theme)
  if (cache === undefined) byTheme.set(theme, (cache = { byName: new Map() }))
  return cache
}

function listed(definition: Definition, variables: Variables, theme: Theme): Listed {
  const cache = listedCacheFor(variables, theme)
  let found = cache.byName.get(definition.name)
  if (found === undefined) {
    found = computeListed(definition, variables, theme)
    cache.byName.set(definition.name, found)
  }
  return found
}

export function blocks(variables: Variables = defaults(), theme = newDeckTheme) {
  const cache = listedCacheFor(variables, theme)
  cache.all ??= [...blockDefinitions.values()].map((definition) => listed(definition, variables, theme))
  return [...cache.all]
}

export function blockOf(name: string, variables: Variables = defaults(), theme = newDeckTheme) {
  const definition = definitionNamed(name)
  return definition === undefined ? undefined : listed(definition, variables, theme)
}

export function blockGuide(name: string) {
  const definition = definitionNamed(name)
  return definition === undefined ? undefined : guideOf(definition, defaults(), kitFor)
}

export function partsOf(
  name: string,
  props: unknown = {},
  observe: (part: string, props: unknown) => void = () => {},
): readonly string[] {
  const definition = definitionNamed(name)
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

type Deck = {
  readonly theme: Theme
  readonly size: Props["size"]
  readonly values?: DeckValues | undefined
  readonly free?: number
}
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
  const ranked = [...blockDefinitions.values()]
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
  const definition = typeof name === "string" ? definitionNamed(name) : undefined
  if (definition !== undefined) return definition
  if (typeof name !== "string" || name === "") throw new BlockPropertyError("block", `Name a block. ${kitSkill}`)
  if (isRetired(name))
    throw new BlockPropertyError(
      "block",
      `The ${name} block was retired, so it cannot be redrawn. Its layers stay on the slide and take edits as layers. To redraw this content, delete it and insert another block. ${kitSkill}`,
    )
  throw new BlockPropertyError(
    "block",
    `No block has that name. The closest spelling is ${closestBlocks(name).join(" or ")}. ${kitSkill}`,
  )
}

function resolvedWith(owner: string, frame: TemplateNode, variables: Variables): TreeNode {
  checkJoins(frame)
  const partBindings: Readonly<Record<string, string | undefined>> | undefined = definitionNamed(owner)?.partBindings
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

export function resolvedTree(owner: string, frame: TemplateNode, { theme, size, values }: Deck): TreeNode {
  return resolvedWith(owner, frame, variablesOf(theme, size, values))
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

type Draw = ((form: string, width?: number, level?: number) => TreeNode) & { readonly levels: number }

function drawing(definition: Definition, raw: unknown, deck: Deck, by = 1): Draw {
  const variables = variablesOf(deck.theme, deck.size, deck.values)
  const squeeze = by === 1 || definition.spacing === undefined ? {} : squeezed(variables, definition.spacing, by)
  const kit = kitFor(definition, { theme: deck.theme, variables, squeeze })
  const kits = [...definition.fillsOf(raw, kit), kit]
  const draw = (form: string, width?: number, level = kits.length - 1) =>
    linkedTree(definition, definition.build(raw, kits[level]!, form, width), form, variables)
  return Object.assign(draw, { levels: kits.length })
}

type Measured = Laid & { readonly fault: string | undefined }
type Choice = { readonly tree: TreeNode; readonly laid?: Measured; readonly level?: number }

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

function measured(tree: TreeNode, room: Room, { theme, size, values, free }: Deck, definition: Definition): Measured {
  const props = tree.props as Settable
  const placed = { ...tree, props: { ...props, box: { ...props.box!, x: 0, y: 0, ...room } } }
  const { doom: fold, slides } = laidOut(definition.name, placed, { theme, size })
  const [drawn] = resolveSlide(fold, slides[0]!, estimate)
  const laid = { doom: fold, drawn: drawn!, variables: variablesOf(theme, size, values) }
  return { ...laid, fault: faultIn(laid, slides[0]!, fillsOf(tree, definition), definition.checkLines, free) }
}

function chooser(definition: Definition, draw: Draw, deck: Deck) {
  const { forms } = definition
  const drawn = new Map<string, TreeNode>()
  return (room: Room): Choice => {
    const width = definition.fitWidth === true ? room.w : undefined
    const base = draw.levels - 1
    const treeOf = (form: string, level = base) => {
      const key = `${form}/${String(width)}/${String(level)}`
      return drawn.get(key) ?? drawn.set(key, draw(form, width, level)).get(key)!
    }
    let tried: Choice | undefined
    for (const form of forms) {
      const filled = firstFilled(
        base,
        room,
        (level) => treeOf(form, level),
        (tree) => measured(tree, room, deck, definition),
      )
      if (filled !== undefined) return filled
      const tree = treeOf(form)
      if (!fitsRoom(tree, room)) continue
      const laid = measured(tree, room, deck, definition)
      tried = { tree, laid }
      if (laid.fault === undefined) return tried
    }
    if (tried !== undefined) return tried
    const tree = treeOf(forms.at(-1)!)
    const across = room.w === undefined ? {} : { w: room.w }
    return fitsRoom(tree, across) ? { tree, laid: measured(tree, across, deck, definition) } : { tree }
  }
}

function tightened(definition: Definition, raw: unknown, room: Room, deck: Deck, fault: string) {
  if (definition.spacing === undefined) return undefined
  return nearFit(fault, (by) => {
    try {
      const { tree, laid } = chooser(definition, drawing(definition, raw, deck, by), deck)(room)
      return laid !== undefined && laid.fault === undefined ? tree : undefined
    } catch (error) {
      if (error instanceof BlockPropertyError) return undefined
      throw error
    }
  })
}

function fitted(definition: Definition, raw: unknown, room: Room, deck: Deck, advise: boolean): TreeNode {
  const choose = chooser(definition, drawing(definition, raw, deck), deck)
  const { tree, laid } = choose(room)
  const width = (tree.props as Settable).sizing?.minW ?? 0
  const variables = variablesOf(deck.theme, deck.size, deck.values)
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
    const tight = advise ? tightened(definition, raw, room, deck, laid.fault) : undefined
    if (tight !== undefined) return tight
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
    const cheapest =
      advise && definition.family === "architecture-diagrams"
        ? heightNote(laid.fault, raw, (props) => fitsAs(definition, props, room, deck))
        : ""
    throw new BlockPropertyError(
      "box",
      `${definition.name}: at ${String(at)} px wide ${laid.fault}.${cheapest} ${fix}${own}`,
    )
  }
  return tree
}

function advised(error: unknown, definition: Definition, raw: unknown, room: Room, deck: Deck): unknown {
  return routeNote(error, raw, (props) => fitsAs(definition, props, room, deck))
}

function fittedAdvised(definition: Definition, raw: unknown, room: Room, deck: Deck): TreeNode {
  try {
    return fitted(definition, raw, room, deck, true)
  } catch (error) {
    throw advised(error, definition, raw, room, deck)
  }
}

function fitsAs(definition: Definition, props: unknown, room: Room, deck: Deck): Verdict {
  try {
    fitted(definition, props, room, deck, false)
    return "fits"
  } catch (error) {
    return error instanceof BlockPropertyError && error.field === "box" ? "tall" : "invalid"
  }
}

type NamedPicture = { readonly name: string; readonly field: string }

export function picturesOf(name: unknown, raw: unknown, assets: ReadonlyMap<string, string> = new Map()) {
  const schema: Schema | undefined = typeof name === "string" ? definitionNamed(name)?.props : undefined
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

export function filledKit(
  definition: Definition,
  raw: unknown,
  { room = {}, ...deck }: Deck & { readonly room?: Room },
) {
  const kit = kitFor(definition, { theme: deck.theme, variables: variablesOf(deck.theme, deck.size, deck.values) })
  const kits = [...definition.fillsOf(raw, kit), kit]
  if (kits.length === 1) return kit
  try {
    return kits[chooser(definition, drawing(definition, raw, deck), deck)(room).level ?? kits.length - 1]!
  } catch (error) {
    if (error instanceof BlockPropertyError) return kit
    throw error
  }
}

export function block(name: unknown, raw: unknown, { room = {}, ...deck }: Deck & { readonly room?: Room }): TreeNode {
  return fittedAdvised(definitionOf(name), raw, room, deck)
}

export function rebuildOf(origin: Props["origin"], raw: unknown, { room, ...deck }: Deck & { readonly room: Room }) {
  const definition = definitionOf(origin.block)
  const given = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? { ...origin.props, ...raw } : raw
  const was = origin.form !== undefined && definition.forms.includes(origin.form) ? origin.form : definition.forms[0]!
  const base = drawing(definition, origin.props, deck)(was, definition.fitWidth === true ? room.w : undefined)
  const next = fittedAdvised(definition, given, room, deck)
  return keepTableSlots({ ...origin, block: definition.name }, base, next)
}
