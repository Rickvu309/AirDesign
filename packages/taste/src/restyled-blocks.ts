import {
  boundValue,
  deckOf,
  type Node,
  onDeck,
  type PlacementRules,
  propOf,
  sameValue,
  type TreeNode,
  type Variables,
} from "@airdesign/doom"

import { BlockPropertyError } from "./block-props.js"
import { kitFor } from "./parts/index.js"
import { variablesOf } from "./variables.js"
import { block, blockDefinitions, linkedTree } from "./blocks/index.js"

function roomAfter(node: Node, variables: Variables) {
  const box = propOf(node, "box")
  if (box === undefined) return {}
  const bound = propOf(node, "bound")
  const side = (axis: "w" | "h") => {
    const field = `box.${axis}`
    const name = bound?.[field]
    const value = name === undefined ? undefined : boundValue(variables, name, field)
    return typeof value === "number" ? value : box[axis]
  }
  return { w: side("w"), h: side("h") }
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
    let nextForm = form
    if (definition.forms.length > 1) {
      try {
        const fitted = block(origin.block, origin.props, { theme, size, room: roomAfter(node, variables) })
        const fittedOrigin = typeof fitted.props === "function" ? undefined : fitted.props?.origin
        nextForm = fittedOrigin?.form ?? definition.forms[0]!
      } catch (error) {
        if (!(error instanceof BlockPropertyError)) throw error
      }
    }
    const next = definition.build(origin.props, kitFor(definition, { theme, variables }), nextForm)
    const same = form === nextForm && sameValue(was.frame, next.frame)
    if (same && !monoChanged) continue
    const base = linkedTree(definition, was, form, prior)
    const legacyBase = monoChanged ? withoutMonoBindings(base) : base
    if (same && legacyBase === base) continue
    yield {
      op: "rebuild",
      target: node.id,
      base: legacyBase,
      next: same ? base : linkedTree(definition, next, nextForm, prior),
    }
  }
}
