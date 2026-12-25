import {
  type DeckValues,
  deckOf,
  type Doom,
  type Node,
  onDeck,
  type PlacementRules,
  propOf,
  refitBox,
  type ProductSize,
  type Props,
  sameValue,
  type Theme,
  type TreeNode,
} from "@airdesign/doom"

import { BlockPropertyError, BuildBudgetError, CallBudgetError, withinBudget } from "./tree/index.js"
import { variablesOf } from "./variables/index.js"
import { savedProps } from "./catalog/block-lookup.js"
import {
  block,
  definitionNamed,
  drawnAt,
  filledKit,
  filledTree,
  linkedTree,
  roomOfLayer,
  scalesWithPage,
} from "./catalog/index.js"

const boxSides = ["x", "y", "w", "h"] as const

function withRefit(tree: TreeNode, node: Node, box: Props["box"], keepWidth = false): TreeNode {
  const props = typeof tree.props === "function" ? undefined : tree.props
  if (props?.box === undefined) return tree
  const bound = propOf(node, "bound")
  const kept = Object.fromEntries(
    boxSides.flatMap((side) =>
      bound?.[`box.${side}`] === undefined && (side !== "w" || !keepWidth) ? [[side, box[side]]] : [],
    ),
  )
  return { ...tree, props: { ...props, box: { ...props.box, ...kept } } }
}

function withoutMonoBindings(tree: TreeNode): TreeNode {
  const props = typeof tree.props === "function" ? undefined : tree.props
  const children = tree.children?.map(withoutMonoBindings)
  const entries = Object.entries(props?.bound ?? {})
  const kept = entries.filter(([, name]) => name !== "font.mono")
  if (entries.length === kept.length && children?.some((child, at) => child !== tree.children?.[at]) !== true)
    return tree
  return {
    ...tree,
    ...(props === undefined || entries.length === kept.length
      ? {}
      : { props: { ...props, bound: Object.fromEntries(kept) } }),
    ...(children === undefined ? {} : { children }),
  }
}

export function blocksOnDeck(fold: Doom): readonly string[] {
  const names = new Set<string>()
  for (const node of fold.nodes.values()) {
    const origin = propOf(node, "origin")
    if (origin !== undefined && onDeck(fold.nodes, node.id)) names.add(origin.block)
  }
  return [...names]
}

type Restyle = {
  readonly before: ReturnType<typeof deckOf>
  readonly prior: ReturnType<typeof variablesOf>
  readonly variables: ReturnType<typeof variablesOf>
  readonly deck: { readonly theme: Theme; readonly size: ProductSize; readonly values?: DeckValues | undefined }
  readonly resized: boolean
  readonly monoChanged: boolean
}

type Definition = NonNullable<ReturnType<typeof definitionNamed>>
type Rebuild =
  | { readonly op: "rebuild"; readonly target: Node["id"]; readonly base: TreeNode; readonly next: TreeNode }
  | undefined

function redrawnOnPage(node: Node, origin: Props["origin"], { before, variables, deck }: Restyle) {
  const held = propOf(node, "box")
  const fitted = refitBox(node, variables, before.size, deck.size)
  if (held === undefined || fitted === undefined) return undefined
  const room = propOf(node, "sizing")?.h === "hug" ? { w: fitted.w } : { w: fitted.w, h: fitted.h }
  const base = withRefit(drawnAt(origin, before, roomOfLayer(node)).tree, node, held)
  const next = withRefit(drawnAt(origin, deck, room).tree, node, fitted)
  return sameValue(base, next) ? undefined : { op: "rebuild" as const, target: node.id, base, next }
}

function restyledNode(
  node: Node,
  origin: Props["origin"],
  definition: Definition,
  at: Restyle,
  unprinted = false,
): Rebuild {
  if (scalesWithPage(definition, at.deck.size)) return redrawnOnPage(node, origin, at)
  const unchanged = () => restyledNode(node, origin, definition, at, true) === undefined
  if (!unprinted && definition.prints?.(origin.props) === true && unchanged()) return undefined
  const { before, prior, variables, resized, monoChanged } = at
  const { theme, size, values } = at.deck
  const form = origin.form !== undefined && definition.forms.includes(origin.form) ? origin.form : definition.forms[0]!
  const props = resized ? savedProps(definition, origin) : origin.props
  const held = propOf(node, "box")
  const fitWidth = definition.fitWidth === true
  const fitHeight = definition.fitHeight === true && propOf(node, "sizing")?.h === "fixed"
  let was: ReturnType<typeof definition.build>
  try {
    was = definition.build(
      props,
      filledKit(definition, props, {
        theme: before.theme,
        size: before.size,
        values: before.values,
        room: held === undefined ? {} : { w: held.w, h: held.h },
      }),
      form,
      fitWidth ? held?.w : undefined,
      fitHeight ? held?.h : undefined,
      unprinted,
    )
  } catch (error) {
    if (error instanceof BlockPropertyError) return undefined
    throw error
  }
  const fitted = refitBox(node, variables, before.size, size)
  const bodyWidth = "layout.region.body.w"
  const body = Number(variables[bodyWidth])
  const room =
    resized && fitWidth && fitted !== undefined && held !== undefined && held.w === prior[bodyWidth]
      ? { ...fitted, w: body, x: held.x === (before.size.w - held.w) / 2 ? (size.w - body) / 2 : fitted.x }
      : fitted
  const refit =
    resized &&
    room !== undefined &&
    held !== undefined &&
    boxSides.some((side) => propOf(node, "bound")?.[`box.${side}`] === undefined && room[side] !== held[side])
  let nextForm = form
  if (definition.forms.length > 1) {
    try {
      const fitted = block(origin.block, props, { theme, size, values, room: room ?? {} })
      const fittedOrigin = typeof fitted.props === "function" ? undefined : fitted.props?.origin
      nextForm = fittedOrigin?.form ?? definition.forms[0]!
    } catch (error) {
      if (!(error instanceof BlockPropertyError)) throw error
    }
  }
  const next = definition.build(
    props,
    filledKit(definition, props, { theme, size, values, room: room ?? {} }),
    nextForm,
    fitWidth ? room?.w : undefined,
    fitHeight ? room?.h : undefined,
    unprinted,
  )
  const hugs = propOf(node, "sizing")?.h === "hug"
  const heldRoom = roomOfLayer(node)
  const nextRoom = room === undefined ? heldRoom : hugs ? { w: room.w } : { w: room.w, h: room.h }
  const plain = linkedTree(definition, was, form, prior)
  const base = filledTree(definition, plain, heldRoom, before)
  const fills = base !== plain
  const same = form === nextForm && sameValue(was.frame, next.frame) && !fills
  if (same && !monoChanged && !refit) return undefined
  const legacyBase = monoChanged ? withoutMonoBindings(base) : base
  if (same && legacyBase === base && !refit) return undefined
  const rebuilt = same
    ? base
    : fills
      ? filledTree(definition, linkedTree(definition, next, nextForm, variables), nextRoom, at.deck)
      : linkedTree(definition, next, nextForm, prior, variables)
  return {
    op: "rebuild" as const,
    target: node.id,
    base: refit ? withRefit(legacyBase, node, held) : legacyBase,
    next: refit ? withRefit(rebuilt, node, room, fitWidth) : rebuilt,
  }
}

export function* restyleSteps(
  fold: Doom,
  { theme, size, values }: Parameters<NonNullable<PlacementRules["restyle"]>>[1],
): Generator<Rebuild> {
  const before = deckOf(fold)
  const prior = variablesOf(before.theme, before.size, before.values)
  const variables = variablesOf(theme, size, values)
  const at: Restyle = {
    before,
    prior,
    variables,
    deck: { theme, size, values },
    resized: !sameValue(before.size, size),
    monoChanged: prior["font.mono"] !== variables["font.mono"],
  }
  for (const node of fold.nodes.values()) {
    const origin = propOf(node, "origin")
    if (origin === undefined || !onDeck(fold.nodes, node.id)) continue
    const definition = definitionNamed(origin.block)
    if (definition === undefined) continue
    try {
      yield withinBudget(definition.name, () => restyledNode(node, origin, definition, at))
    } catch (error) {
      if (!(error instanceof BuildBudgetError) || error instanceof CallBudgetError) throw error
      yield undefined
    }
  }
}

export const restyledBlocks: NonNullable<PlacementRules["restyle"]> = function* (fold, look) {
  for (const restyled of restyleSteps(fold, look)) if (restyled !== undefined) yield restyled
}
