import type { TreeNode } from "@airdesign/doom"

import type { Room } from "../families/kit/index.js"
import { BlockPropertyError } from "../tree/index.js"
import type { definitions } from "./block-list.js"
import { drawnLarger } from "./drawn-larger.js"
import { fitsRoom } from "./fill-levels.js"
import { atScale, type Deck, largestThatFits, roomAt, scalesFor, variablesIn } from "./page-scale.js"

type Definition = (typeof definitions)[number]
type Settable = Exclude<NonNullable<TreeNode["props"]>, (...args: never[]) => unknown>
type OnPage = { readonly tree: TreeNode; readonly scale: number }
type Fit = (room: Room, on: Deck, last: boolean) => TreeNode

function fittedOnPage(definition: Definition, room: Room, deck: Deck, fit: Fit): OnPage {
  const scales = scalesFor(definition, deck.size)
  const body = definition.fills === "slide" ? deck.size.w : Number(variablesIn(deck)["layout.region.body.w"])
  const free = Math.min(deck.free ?? Infinity, room.h ?? Infinity)
  const held = { ...deck, ...(free === Infinity ? {} : { free }) }
  const draw = (scale: number, own: Deck, at: Room, last: boolean): OnPage => {
    const on = atScale(own, scale)
    const within = roomAt(at, scale)
    const drawn = fit(within, on, last)
    if (!last && !fitsRoom(drawn, within))
      throw new BlockPropertyError("box", `${definition.name}: this needs more room at this size.`)
    const tree = drawnLarger(drawn, on.look)
    const { box, sizing } = tree.props as Settable
    const w = at.w === room.w ? Math.min(Math.ceil(box?.w ?? 0), at.w ?? Infinity) : at.w!
    return { tree: sizing?.w === "fixed" ? withWidth(tree, w) : tree, scale }
  }
  const atItsWidth = (scale: number): OnPage => {
    const natural = draw(scale, held, room, false)
    const { box, sizing } = natural.tree.props as Settable
    if (sizing?.w !== "fixed") return natural
    return draw(scale, held, { ...room, w: box!.w }, false)
  }
  const larger = scales.slice(0, -1)
  const across = { ...room, w: room.w ?? body }
  const first = largestThatFits(larger.map((scale) => () => draw(scale, held, across, false)))
  if (first === undefined) return draw(scales.at(-1)!, deck, room, true)
  const compact = (first.tree.props as Settable).origin?.form !== definition.forms[0]
  const found = compact ? withLargestWords(first, scales, (scale) => draw(scale, held, across, false)) : first
  return (room.w === undefined ? largestThatFits([() => atItsWidth(found.scale)]) : undefined) ?? found
}

function largestWords({ props, children = [] }: TreeNode): number {
  const spans = typeof props === "function" ? [] : (props?.text?.spans ?? [])
  return Math.max(0, ...spans.map(({ size = 0 }) => size), ...children.map(largestWords))
}

function withLargestWords(first: OnPage, scales: readonly number[], draw: (scale: number) => OnPage): OnPage {
  let best = first
  for (const scale of scales.filter((each) => each < first.scale)) {
    const next = largestThatFits([() => draw(scale)])
    if (next !== undefined && largestWords(next.tree) > largestWords(best.tree)) best = next
  }
  return best
}

function withWidth(tree: TreeNode, w: number): TreeNode {
  const props = tree.props as Settable
  return { ...tree, props: { ...props, box: { ...props.box!, w } } }
}

export function heldOnPage(definition: Definition, room: Room, deck: Deck, fit: Fit): TreeNode {
  const { tree, scale } = fittedOnPage(definition, room, deck, fit)
  const { box, sizing } = tree.props as Settable
  if (room.h === undefined || sizing?.h !== "hug") return tree
  const { free: _free, ...open } = deck
  const loose = fittedOnPage(definition, { w: room.w ?? box!.w }, open, (within, on) => fit(within, on, false))
  if (loose.scale === scale) return tree
  return {
    ...tree,
    props: { ...(tree.props as Settable), box: { ...box!, h: room.h }, sizing: { ...sizing, h: "fixed" } },
  }
}
