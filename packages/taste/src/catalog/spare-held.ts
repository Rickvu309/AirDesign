import {
  type Doom,
  type NodeId,
  type Props,
  type TreeNode,
  childrenOf as layersIn,
  deckOf,
  propOf,
  resolveSlide,
} from "@airdesign/doom"

import { definitionNamed } from "./block-names.js"
import { drawnAt } from "./index.js"
import { laidOut } from "./laid-out.js"
import { fitMeasure } from "../variables/index.js"

type Settable = Exclude<NonNullable<TreeNode["props"]>, (...args: never[]) => unknown>

type Spot = { readonly x: number; readonly y: number; readonly w: number }

const holds = (box: Props["box"], at: Spot | undefined) =>
  at === undefined || (box.x < at.x + at.w && at.x < box.x + box.w && box.y < at.y && at.y < box.y + box.h)

export function spareHeld(fold: Doom, parent: NodeId, at?: Spot) {
  const deck = deckOf(fold)
  const filled = layersIn(fold, parent).flatMap((node) => {
    const origin = propOf(node, "origin")
    const box = propOf(node, "box")
    if (origin === undefined || box === undefined || !holds(box, at)) return []
    const definition = definitionNamed(origin.block)
    if (definition === undefined) return []
    const { fills } = drawnAt(origin, deck, box)
    if (!fills && (at === undefined || definition.fills !== "margins")) return []
    const plain = drawnAt(origin, deck, { w: box.w }).tree
    const { doom: laid, slides } = laidOut(origin.block, plainAt(plain), deck)
    const [drawn] = resolveSlide(laid, slides[0]!, fitMeasure)
    const h = drawn === undefined ? box.h : Math.ceil(drawn.box.h)
    if (h >= box.h || (at !== undefined && box.y + h > at.y)) return []
    return [{ target: node.id, y: box.y, h }]
  })
  return filled.toSorted((a, b) => b.y - a.y)[0]
}

const plainAt = (tree: TreeNode): TreeNode => {
  const props = tree.props as Settable
  return { ...tree, props: { ...props, box: { ...props.box!, x: 0, y: 0 } } }
}
