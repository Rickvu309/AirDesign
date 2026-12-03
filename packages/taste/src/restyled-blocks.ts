import {
  boundValue,
  deckOf,
  type Node,
  onDeck,
  type PlacementRules,
  propOf,
  type Props,
  sameValue,
  type TreeNode,
  type Variables,
} from "@airdesign/doom"

import { BlockPropertyError } from "./block-props.js"
import { kitFor } from "./parts/index.js"
import { variablesOf } from "./variables.js"
import { block, blockDefinitions, linkedTree } from "./blocks/index.js"

function boxAfter(node: Node, variables: Variables, before: Props["size"], size: Props["size"]) {
  const box = propOf(node, "box")
  if (box === undefined) return undefined
  const bound = propOf(node, "bound")
  const valueOf = (side: "x" | "y" | "w" | "h") => {
    const field = `box.${side}`
    const name = bound?.[field]
    const value = name === undefined ? undefined : boundValue(variables, name, field)
    return typeof value === "number" ? value : undefined
  }
  const fit = (position: "x" | "y", length: "w" | "h") => {
    const start = valueOf(position)
    const extent = valueOf(length)
    if (before[length] === size[length]) return [start ?? box[position], extent ?? box[length]] as const
    const ratio = size[length] / before[length]
    const available = size[length] - Math.max(0, start ?? 0)
    const span = extent ?? Math.min(box[length] * ratio, Math.max(0, available))
    return [start ?? Math.max(0, Math.min(box[position] * ratio, size[length] - span)), span] as const
  }
  const [x, w] = fit("x", "w")
  const [y, h] = fit("y", "h")
  return { ...box, x, y, w, h }
}

function withRefit(tree: TreeNode, node: Node, box: Props["box"]): TreeNode {
  const props = typeof tree.props === "function" ? undefined : tree.props
  if (props?.box === undefined) return tree
  const bound = propOf(node, "bound")
  const kept = Object.fromEntries(
    (["x", "y", "w", "h"] as const).flatMap((side) =>
      bound?.[`box.${side}`] === undefined ? [[side, box[side]]] : [],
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

export const restyledBlocks: NonNullable<PlacementRules["restyle"]> = function* (fold, { theme, size }) {
  const before = deckOf(fold)
  const prior = variablesOf(before.theme, before.size)
  const variables = variablesOf(theme, size)
  const resized = !sameValue(before.size, size)
  const monoChanged = prior["font.mono"] !== variables["font.mono"]
  for (const node of fold.nodes.values()) {
    const origin = propOf(node, "origin")
    if (origin === undefined || !onDeck(fold.nodes, node.id)) continue
    const definition = blockDefinitions.get(origin.block)
    if (definition === undefined) continue
    const form =
      origin.form !== undefined && definition.forms.includes(origin.form) ? origin.form : definition.forms[0]!
    let was: ReturnType<typeof definition.build>
    try {
      was = definition.build(origin.props, kitFor(definition, { theme: before.theme, variables: prior }), form)
    } catch (error) {
      if (error instanceof BlockPropertyError) continue
      throw error
    }
    const room = boxAfter(node, variables, before.size, size)
    const held = propOf(node, "box")
    const refit =
      resized &&
      room !== undefined &&
      held !== undefined &&
      (["x", "y", "w", "h"] as const).some(
        (side) => propOf(node, "bound")?.[`box.${side}`] === undefined && room[side] !== held[side],
      )
    let nextForm = form
    if (definition.forms.length > 1) {
      try {
        const fitted = block(origin.block, origin.props, { theme, size, room: room ?? {} })
        const fittedOrigin = typeof fitted.props === "function" ? undefined : fitted.props?.origin
        nextForm = fittedOrigin?.form ?? definition.forms[0]!
      } catch (error) {
        if (!(error instanceof BlockPropertyError)) throw error
      }
    }
    const next = definition.build(origin.props, kitFor(definition, { theme, variables }), nextForm)
    const same = form === nextForm && sameValue(was.frame, next.frame)
    if (same && !monoChanged && !refit) continue
    const base = linkedTree(definition, was, form, prior)
    const legacyBase = monoChanged ? withoutMonoBindings(base) : base
    if (same && legacyBase === base && !refit) continue
    const rebuilt = same ? base : linkedTree(definition, next, nextForm, prior)
    yield {
      op: "rebuild",
      target: node.id,
      base: refit ? withRefit(legacyBase, node, held) : legacyBase,
      next: refit ? withRefit(rebuilt, node, room) : rebuilt,
    }
  }
}
