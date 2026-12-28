import {
  type ProductSize,
  type Props,
  type Resolved,
  type TreeNode,
  type Variables,
  boundValue,
  limits,
  numberVariable,
  resolveSlide,
} from "@airdesign/doom"
import {
  BlockPropertyError,
  CallBudgetError,
  DrawnAway,
  BuildBudgetError,
  drawingUpTo,
  givenProps,
  spendBuild,
  unlessSpent,
  withinBudget,
} from "../tree/index.js"
import type { TemplateNode } from "../tree/index.js"
import { kitFor } from "../parts/index.js"
import { bindingProblem } from "../pieces.js"
import { limitOf, pastBody } from "./block-room.js"
import { fitMeasure, variablesOf } from "../variables/index.js"
import { firstFilled, fitsRoom } from "./fill-levels.js"
import { widthSteps, widthThatFits } from "./width-that-fits.js"
import type { definitions } from "./block-list.js"
import { definitionNamed } from "./block-names.js"
import { resolvedMinimum } from "./block-minimums.js"
import { narrowAware } from "./in-room.js"
import { laidOut, laidSteps } from "./laid-out.js"
import type { Laid, Room } from "../families/kit/index.js"
import { heightNote, routeNote, type Verdict } from "./block-advice.js"
import { nearFit, squeezed } from "../families/kit/index.js"
import { px } from "./problem-words.js"
import { faultIn, labelGapOf } from "./block-fault.js"
import { keepTableSlots } from "./table-rebuild.js"
import { fresh } from "./drawn-fresh.js"
import { filled, fillSortOf, keepsType, leftOf } from "./block-fill.js"
import { fillStops } from "./fill-stops.js"
import { definitionOf, savedProps } from "./block-lookup.js"
import { sentWords } from "./sent-words.js"
import { drawnOnce } from "./drawn-once.js"
export { drawingAt, keptDrawing, propsAt, sketchAt } from "./block-sketch.js"
import { checkJoins, resolved } from "./template-joins.js"
import { drawnLarger } from "./drawn-larger.js"
import { heldOnPage } from "./fit-on-page.js"
import { refusedOnPage } from "./page-refusal.js"
import { atScale, type Deck, roomAt, scalesFor, variablesIn } from "./page-scale.js"

export { blockDefinitions, definitionNamed, isRetired, loadBlocks, unloadedBlocks } from "./block-names.js"
export { picturesOf } from "./pictures-of.js"
export { castOf, growthOf, nearestOf } from "./nearest-of.js"
export { roomOfLayer } from "./block-room.js"
export { blockGuide, blockOf, blocks } from "./listed-blocks.js"

type Settable = Exclude<NonNullable<TreeNode["props"]>, (...args: never[]) => unknown>
type Definition = (typeof definitions)[number]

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

export function filledTree(definition: Definition, tree: TreeNode, room: Room, deck: Deck, known?: Resolved) {
  const stops = fillStops(deck, keepsType(definition.name))
  return filled(tree, room, fillSortOf(definition.name, definition.layout), stops, deck, known, deck.top === true)
}

type Draw = ((form: string, width?: number, level?: number, height?: number) => TreeNode) & {
  readonly levels: number
}

function drawing(definition: Definition, raw: unknown, deck: Deck, by = 1): Draw {
  const variables = variablesIn(deck)
  const squeeze = by === 1 || definition.spacing === undefined ? {} : squeezed(variables, definition.spacing, by)
  const kit = kitFor(definition, { theme: deck.theme, variables, squeeze })
  const kits = [...definition.fillsOf(raw, kit), kit]
  const draw = (form: string, width?: number, level = kits.length - 1, height?: number) =>
    linkedTree(definition, definition.build(raw, kits[level]!, form, width, height), form, variables)
  return Object.assign(draw, { levels: kits.length })
}

type Measured = Laid & { readonly fault: string | undefined }
type Choice = { readonly tree: TreeNode; readonly laid?: Measured; readonly level?: number }

function fillsOf(tree: TreeNode, definition: Definition) {
  return (tree.props as Settable).origin?.form === "poster" ? "slide" : definition.fills
}

function measured(tree: TreeNode, room: Room, deck: Deck, definition: Definition, asked = deck.past): Measured {
  const { theme, size, free, rules } = deck
  const props = tree.props as Settable
  const placed = { ...tree, props: { ...props, box: { ...props.box!, x: 0, y: 0, ...room } } }
  const { doom: fold, slides } = laidOut(definition.name, placed, { theme, size })
  spendBuild(laidSteps(fold))
  const [drawn] = resolveSlide(fold, slides[0]!, fitMeasure)
  const laid = { doom: fold, drawn: drawn!, variables: variablesIn(deck) }
  return {
    ...laid,
    fault:
      faultIn(
        { ...laid, rules },
        slides[0]!,
        fillsOf(tree, definition),
        definition.checkLines,
        free,
        labelGapOf(definition.labelsApart, theme),
        asked,
      ) ?? definition.clash?.(laid),
  }
}

const heightOf = (definition: Definition, room: Room) =>
  definition.fitHeight === true && room.h !== undefined && room.h > 0 ? room.h : undefined

function plainAt(origin: Props["origin"], deck: Deck, room: Room) {
  const definition = definitionOf(origin.block)
  const form = origin.form !== undefined && definition.forms.includes(origin.form) ? origin.form : definition.forms[0]!
  const width = definition.fitWidth === true ? room.w : undefined
  const draw = drawing(definition, savedProps(definition, origin), deck)
  const level = definition.clash || definition.leastWhenNarrow ? chooser(definition, draw, deck)(room).level : undefined
  return { definition, plain: draw(form, width, level, heightOf(definition, room)) }
}

export const scalesWithPage = (definition: Definition, size: ProductSize) => scalesFor(definition, size).length > 0

export const drawnAt = (origin: Props["origin"], deck: Deck, room: Room) =>
  drawnOnce(origin, deck, room, () =>
    withinBudget(origin.block, () => {
      const definition = definitionOf(origin.block)
      if (scalesWithPage(definition, deck.size))
        return { tree: drawnOnPage(definition, origin, deck, room), fills: true }
      const { plain } = plainAt(origin, deck, room)
      const tree = filledTree(definition, plain, room, deck)
      return { tree, fills: tree !== plain }
    }),
  )

export const spareOf = (origin: Props["origin"], deck: Deck, room: Room & { readonly h: number }): number =>
  withinBudget(origin.block, () => {
    const { definition, plain } = plainAt(origin, deck, room)
    const stops = fillStops(deck, keepsType(definition.name))
    return leftOf(plain, room, fillSortOf(definition.name, definition.layout), stops, deck)
  })

function chooser(definition: Definition, draw: Draw, deck: Deck) {
  const { forms } = definition
  const drawn = new Map<string, TreeNode>()
  const choose = (room: Room): Choice => {
    const width = definition.fitWidth === true ? room.w : undefined
    const height = heightOf(definition, room)
    const base = draw.levels - 1
    const treeOf = (form: string, level = base) => {
      const key = `${form}/${String(width)}/${String(level)}/${String(height)}`
      return drawn.get(key) ?? drawn.set(key, draw(form, width, level, height)).get(key)!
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
  return narrowAware(definition, deck, choose, (tree, within) => measured(tree, within, deck, definition))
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

const onPage = (definition: Definition, raw: unknown, room: Room, deck: Deck, advise: boolean): TreeNode =>
  heldOnPage(definition, room, deck, (within, on, last) => fittedAt(definition, raw, within, on, last && advise))

function drawnOnPage(definition: Definition, origin: Props["origin"], deck: Deck, room: Room): TreeNode {
  try {
    return onPage(definition, savedProps(definition, origin), room, deck, true)
  } catch (error) {
    if (!(error instanceof BlockPropertyError) || error instanceof BuildBudgetError) throw error
    const scale = scalesFor(definition, deck.size).at(-1)!
    const [on, within] = [atScale(deck, scale), roomAt(room, scale)]
    return drawnLarger(filledTree(definition, plainAt(origin, on, within).plain, within, on), on.look)
  }
}

const fitted = (definition: Definition, raw: unknown, room: Room, deck: Deck, advise: boolean): TreeNode =>
  scalesWithPage(definition, deck.size)
    ? onPage(definition, raw, room, deck, advise)
    : fittedAt(definition, raw, room, deck, advise)

function fittedAt(definition: Definition, raw: unknown, room: Room, given: Deck, advise: boolean): TreeNode {
  const deck = pastBody(definition.fills, room, given)
  const choose = chooser(definition, drawing(definition, raw, deck), deck)
  const { tree, laid } = choose(room)
  const width = (tree.props as Settable).sizing?.minW ?? 0
  const variables = variablesIn(deck)
  if ((room.w ?? Infinity) < width) {
    const kit = kitFor(definition, { theme: deck.theme, variables })
    const minimum = resolvedMinimum(definition.minimumOf(definition.forms.at(-1)!, kit), variables)
    if (width > minimum.w)
      throw new BlockPropertyError(
        "box.w",
        `${definition.name}: give a box at least ${px(width)} wide. ${definition.advice ?? "Use fewer items."}`,
      )
  }
  if (laid === undefined) return tree
  definition.fit?.(laid)
  const hugs = (tree.props as Settable).sizing?.h === "hug"
  const fill = () => filledTree(definition, tree, room, deck, hugs ? laid.drawn : undefined)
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
    const wider = advise
      ? unlessSpent(() => widthThatFits(choose, room, at, limit.w, widthSteps(variables)), undefined)
      : undefined
    const shorter = Object.values(definition.props).some(({ default: value }) => Array.isArray(value))
      ? "Use shorter text or fewer items"
      : "Use shorter text"
    const fix = wider === undefined ? `${shorter}.` : `${shorter}, or a box at least ${String(wider)} px wide.`
    const own = definition.advice === undefined ? "" : ` ${definition.advice}`
    const cheapest =
      advise && definition.family === "architecture-diagrams"
        ? unlessSpent(() => heightNote(laid.fault!, raw, (props) => fitsAs(definition, props, room, deck)), "")
        : ""
    throw new BlockPropertyError(
      "box",
      `${definition.name}: at ${String(at)} px wide ${laid.fault}.${cheapest} ${fix}${own}`,
      wider,
    )
  }
  return fill()
}

function advised(error: unknown, definition: Definition, raw: unknown, room: Room, deck: Deck): unknown {
  return routeNote(error, raw, (props) => fitsAs(definition, props, room, deck))
}

function fittedAdvised(definition: Definition, raw: unknown, room: Room, deck: Deck): TreeNode {
  try {
    return fitted(definition, raw, room, deck, true)
  } catch (error) {
    throw unlessSpent(() => advised(error, definition, raw, room, deck), error)
  }
}

function fitsAs(definition: Definition, props: unknown, room: Room, deck: Deck): Verdict {
  try {
    fitted(definition, props, room, deck, false)
    return "fits"
  } catch (error) {
    if (error instanceof BuildBudgetError || error instanceof DrawnAway) throw error
    return error instanceof BlockPropertyError && error.field === "box" ? "tall" : "invalid"
  }
}

export function filledKit(
  definition: Definition,
  raw: unknown,
  { room = {}, ...deck }: Deck & { readonly room?: Room },
) {
  const kit = kitFor(definition, { theme: deck.theme, variables: variablesIn(deck) })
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
  const definition = definitionOf(name)
  givenProps(definition.name, raw)
  const { free } = deck
  const placed =
    definition.fitHeight === true && room.h === undefined && free !== undefined ? { ...room, h: free } : room
  return refusedOnPage(definition, deck.size, raw, () =>
    fresh(
      sentWords(
        definition.name,
        raw,
        definition.props,
        () => withinBudget(definition.name, () => fittedAdvised(definition, raw, placed, deck)),
        (props) => fitted(definition, props, placed, deck, false),
      ),
    ),
  )
}

export function rebuildOf(origin: Props["origin"], raw: unknown, { room, ...deck }: Deck & { readonly room: Room }) {
  const definition = definitionOf(origin.block)
  const given =
    typeof raw === "object" && raw !== null && !Array.isArray(raw) ? { ...savedProps(definition, origin), ...raw } : raw
  givenProps(definition.name, given)
  return refusedOnPage(definition, deck.size, given, () =>
    sentWords(
      definition.name,
      raw,
      definition.props,
      () =>
        withinBudget(definition.name, () => {
          const base = fresh(drawingUpTo(limits.elements, () => drawnAt(origin, deck, room)).tree)
          const next = fresh(fittedAdvised(definition, given, room, deck))
          return keepTableSlots({ ...origin, block: definition.name }, base, next)
        }),
      (props) => fitted(definition, { ...(given as object), ...props }, room, deck, false),
      given,
    ),
  )
}

export function widthToHold(
  origin: Props["origin"],
  deck: Deck,
  { w, h }: { readonly w: number; readonly h: number },
  widest: number,
): number | undefined {
  const definition = definitionOf(origin.block)
  const variables = variablesIn(deck)
  const props = savedProps(definition, origin)
  const holds = (at: number) => fitsAs(definition, props, { w: at, h }, deck) === "fits"
  try {
    return withinBudget(definition.name, () =>
      holds(w)
        ? w
        : widthThatFits(
            (room) => (holds(room.w ?? w) ? { laid: { fault: undefined } } : {}),
            { h },
            w,
            widest,
            widthSteps(variables),
          ),
    )
  } catch (error) {
    if (error instanceof BuildBudgetError && !(error instanceof CallBudgetError)) return undefined
    throw error
  }
}

export function leastBox(name: string, raw: unknown, deck: Deck): { readonly w: number; readonly h?: number } {
  const definition = definitionOf(name)
  const variables = variablesIn(deck)
  const kit = kitFor(definition, { theme: deck.theme, variables })
  return resolvedMinimum(definition.minimumOf(definition.forms.at(-1)!, kit, raw), variables)
}

export function faultAt(origin: Props["origin"], deck: Deck, room: Room, held?: Props["sizing"]): string | undefined {
  const definition = definitionOf(origin.block)
  try {
    return withinBudget(definition.name, () => {
      const { tree } = drawnAt(origin, deck, room)
      const props = tree.props as Settable
      const placed = held === undefined ? tree : { ...tree, props: { ...props, sizing: { ...props.sizing!, ...held } } }
      return measured(placed, room, deck, definition, room.h).fault
    })
  } catch (error) {
    if (error instanceof BlockPropertyError && !(error instanceof CallBudgetError)) return error.message
    throw error
  }
}
